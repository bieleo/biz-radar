import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { searchOverpass } from "@/lib/server/overpass.server";
import { searchCensus } from "@/lib/server/census.server";
import { searchAllSources } from "@/lib/server/multi.server";
import { fetchSite, isSafeUrl, robotsAllows } from "@/lib/server/ssrf.server";
import { extractSiteData } from "@/lib/server/extract.server";
import { computeOpportunity, SIGNAL_KEYS } from "@/lib/scoring";
import { normalizeUrl } from "@/lib/format";
import { BENEFITS, sectorByValue, sectorLabel } from "@/lib/sectors";
import { LOCAL_MODE } from "@/lib/local/mode";
import { removeCandidate } from "@/lib/remove-candidate";

export const deleteCrmCandidate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ candidateId: z.string().min(1).max(80) }))
  .handler(({ data, context }) => removeCandidate(context.getBase44(), context.user, data.candidateId, LOCAL_MODE));

function parseJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function allSinDatos(detail) {
  const signals = {};
  for (const { key } of SIGNAL_KEYS) signals[key] = { state: "sin_datos", detail };
  return signals;
}

export const searchBusinesses = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      district: z.string().min(1).max(40),
      sector: z.string().min(1).max(40),
      limit: z.number().int().min(1).max(500),
      source: z.enum(["todas", "osm", "censo"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    if (data.source === "censo") return searchCensus(data);
    if (data.source === "osm") return searchOverpass(data);
    return searchAllSources(data);
  });

export const enrichCandidate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ candidateId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const candidate = await base44.entities.Candidate.get(data.candidateId);
    const now = new Date().toISOString();
    const website = normalizeUrl(candidate.website);

    const finish = async (payload, activityDetail) => {
      const record = await base44.entities.Enrichment.create({
        candidate_id: candidate.id,
        website,
        fetched_at: now,
        ...payload,
      });
      await base44.entities.Candidate.update(candidate.id, {
        enriched: true,
        score: payload.score,
        score_summary: payload.summary,
        last_enriched: now,
      });
      await base44.entities.Activity.create({
        candidate_id: candidate.id,
        business_name: candidate.name,
        type: "enriquecido",
        detail: activityDetail,
      });
      return record;
    };

    if (!website) {
      const opportunity = computeOpportunity({
        website: "",
        phone: candidate.phone,
        email: candidate.email || "",
        signals: {},
        socials: {},
      });
      return finish(
        {
          signals: JSON.stringify(allSinDatos("Sin web registrada en la fuente.")),
          provenance: JSON.stringify({}),
          opportunities: JSON.stringify(opportunity.opportunities),
          absences: JSON.stringify([]),
          score: opportunity.score,
          score_breakdown: JSON.stringify(opportunity.breakdown),
          summary:
            "No consta web en la fuente, así que no hay sitio que analizar. Los datos de contacto quedan como «no consta».",
          error: "Sin web registrada en la fuente.",
        },
        `Sin web registrada · oportunidad ${opportunity.score}/100`,
      );
    }

    if (!isSafeUrl(website)) {
      const opportunity = computeOpportunity({
        website,
        phone: candidate.phone,
        email: candidate.email || "",
        signals: {},
        socials: {},
      });
      return finish(
        {
          signals: JSON.stringify(allSinDatos("La dirección web no es analizable.")),
          provenance: JSON.stringify({}),
          opportunities: JSON.stringify(opportunity.opportunities),
          absences: JSON.stringify([]),
          score: opportunity.score,
          score_breakdown: JSON.stringify(opportunity.breakdown),
          summary: "La dirección web publicada no es una URL pública analizable.",
          error: "La dirección web no es válida o no es pública.",
        },
        "Web no analizable",
      );
    }

    // The hosted scanner's DNS/redirect safety has not been validated on private PCs.
    // Do not fetch arbitrary websites from the local network until a hardened scanner is ready.
    if (LOCAL_MODE) {
      const opportunity = computeOpportunity({ website, phone: candidate.phone, email: candidate.email || "", signals: {}, socials: {} });
      return finish({
        signals: JSON.stringify(allSinDatos("Modo local: usa la auditoría manual.")),
        provenance: "{}", opportunities: JSON.stringify(opportunity.opportunities),
        absences: JSON.stringify(opportunity.absences), score: opportunity.score,
        score_breakdown: JSON.stringify(opportunity.breakdown), summary: opportunity.summary,
        error: "Auditoría web automática desactivada en la versión local de prueba.",
      }, "Análisis preliminar local sin visitar la web");
    }
    const robots = await robotsAllows(website);
    if (!robots.allowed) {
      const opportunity = computeOpportunity({
        website,
        phone: candidate.phone,
        email: candidate.email || "",
        signals: {},
        socials: {},
      });
      return finish(
        {
          signals: JSON.stringify(allSinDatos("robots.txt no permite el análisis.")),
          provenance: JSON.stringify({}),
          opportunities: JSON.stringify(opportunity.opportunities),
          absences: JSON.stringify([]),
          score: opportunity.score,
          score_breakdown: JSON.stringify(opportunity.breakdown),
          summary: "El sitio no permite el análisis automático según su robots.txt.",
          error: "robots.txt no permite analizar esta web.",
        },
        "Análisis bloqueado por robots.txt",
      );
    }

    const site = await fetchSite(website);
    if (!site.ok || !site.html) {
      const opportunity = computeOpportunity({
        website,
        phone: candidate.phone,
        email: candidate.email || "",
        signals: {},
        socials: {},
      });
      return finish(
        {
          final_url: site.finalUrl,
          http_status: site.status || 0,
          signals: JSON.stringify(allSinDatos(site.error || "No se pudo cargar la web.")),
          provenance: JSON.stringify({}),
          opportunities: JSON.stringify(opportunity.opportunities),
          absences: JSON.stringify([]),
          score: opportunity.score,
          score_breakdown: JSON.stringify(opportunity.breakdown),
          summary: site.error || "No se pudo cargar la web del negocio.",
          error: site.error || `La web respondió ${site.status}.`,
        },
        "Web no accesible",
      );
    }

    const extracted = extractSiteData(site.html, site.finalUrl);
    const { contacts, signals } = extracted;

    const opportunity = computeOpportunity({
      website,
      phone: candidate.phone,
      email: contacts.email || candidate.email || "",
      signals,
      socials: {
        instagram: contacts.instagram,
        facebook: contacts.facebook,
        linkedin: contacts.linkedin,
      },
    });

    const provenance = {
      website: { value: site.finalUrl, source: "Web del negocio", confidence: 100, checked_at: now },
    };
    const recordContact = (key, value, confidence, source = "Web del negocio (HTML)") => {
      if (value) provenance[key] = { value, source, confidence, checked_at: now };
    };
    recordContact("email", contacts.email, 85);
    recordContact("phone", contacts.phone, 80);
    recordContact("whatsapp", contacts.whatsapp, 85);
    recordContact("instagram", contacts.instagram, 90);
    recordContact("facebook", contacts.facebook, 90);
    recordContact("linkedin", contacts.linkedin, 90);
    recordContact("google_maps_url", contacts.google_maps_url, 75);
    recordContact("booking_url", contacts.booking_url, 80);
    if (candidate.phone) {
      provenance.phone_source = {
        value: candidate.phone,
        source: candidate.source_label || "Fuente de origen",
        confidence: 70,
        checked_at: now,
      };
    }

    let analysis = null;
    try {
      analysis = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Eres analista de un radar de oportunidades de IA y automatización en Barcelona.
Analiza este negocio con HONESTIDAD ABSOLUTA: no inventes datos, no afirmes que el negocio no usa IA y distingue siempre entre "no aparece en la web" y "no existe".

Negocio: ${candidate.name}
Sector: ${sectorLabel(candidate.sector)}
Distrito: ${candidate.district || "no consta"}
Web analizada: ${site.finalUrl}
Datos de contacto localizados: email ${contacts.email || "no consta"}, teléfono ${contacts.phone || "no consta"}, WhatsApp ${contacts.whatsapp || "no consta"}, reservas ${contacts.booking_provider || "no consta"}.
Señales técnicas: ${SIGNAL_KEYS.map(({ key, label }) => `${label}: ${signals[key].state}`).join("; ")}.
Puntuación preliminar calculada: ${opportunity.score}/100.

Contenido de la web (extracto):
"""${extracted.text.slice(0, 5000)}"""

Devuelve:
- resumen: 2-3 frases sobre el estado digital del negocio, sin inventar nada.
- indicios: hasta 4 oportunidades concretas de mejora (título y detalle) justificadas por lo observado.
- recomendaciones: 3 servicios concretos que propondrías a este negocio.
- sector_aparente: sector real según la web (o el mismo si coincide).`,
        response_json_schema: {
          type: "object",
          properties: {
            resumen: { type: "string" },
            indicios: {
              type: "array",
              items: {
                type: "object",
                properties: { titulo: { type: "string" }, detalle: { type: "string" } },
                required: ["titulo", "detalle"],
              },
            },
            recomendaciones: { type: "array", items: { type: "string" } },
            sector_aparente: { type: "string" },
          },
          required: ["resumen", "indicios", "recomendaciones", "sector_aparente"],
        },
      });
    } catch {
      analysis = null;
    }

    const opportunities = [
      ...opportunity.opportunities.map((item) => ({ ...item, origin: "señales técnicas" })),
      ...((analysis?.indicios || []).map((item) => ({
        label: item.titulo,
        detail: item.detalle,
        origin: "análisis IA",
      })) || []),
    ];

    return finish(
      {
        final_url: site.finalUrl,
        http_status: site.status,
        email: contacts.email,
        phone: contacts.phone || candidate.phone || "",
        whatsapp: contacts.whatsapp,
        instagram: contacts.instagram,
        facebook: contacts.facebook,
        linkedin: contacts.linkedin,
        google_maps_url: contacts.google_maps_url,
        booking_url: contacts.booking_url,
        booking_provider: contacts.booking_provider,
        signals: JSON.stringify(signals),
        provenance: JSON.stringify(provenance),
        opportunities: JSON.stringify(opportunities),
        absences: JSON.stringify(opportunity.absences),
        score: opportunity.score,
        score_breakdown: JSON.stringify(opportunity.breakdown),
        summary: analysis?.resumen || opportunity.summary,
        error: "",
      },
      `Enriquecido · oportunidad ${opportunity.score}/100`,
    );
  });

export const generateProposal = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ candidateId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const candidate = await base44.entities.Candidate.get(data.candidateId);
    const [enrichments, audits] = await Promise.all([
      base44.entities.Enrichment.filter({ candidate_id: candidate.id }, { sort: "-created_date", limit: 1 }),
      base44.entities.Audit.filter({ candidate_id: candidate.id }, { sort: "-created_date", limit: 1 }),
    ]);
    const enrichment = enrichments?.items?.[0] || null;
    const audit = audits?.items?.[0] || null;

    const sector = sectorByValue(candidate.sector);
    const setupPrice = sector?.setup || 950;
    const monthlyPrice = sector?.monthly || 129;
    const signals = parseJson(enrichment?.signals, {});
    const opportunities = parseJson(enrichment?.opportunities, []);
    const absences = parseJson(enrichment?.absences, []);
    const checklist = parseJson(audit?.checklist, []);

    const signalsText = Object.entries(signals)
      .map(([key, value]) => `${key}: ${value?.state || "sin_datos"}`)
      .join("; ");

    const prompt = `Redacta un borrador de propuesta comercial en español para este negocio de Barcelona. La propuesta la revisará y enviará una persona: no incluyas promesas de resultados garantizados ni datos que no aparezcan aquí.

Negocio: ${candidate.name}
Sector: ${sectorLabel(candidate.sector)}
Distrito: ${candidate.district || "no consta"}
Web: ${enrichment?.final_url || candidate.website || "no consta"}
Contacto localizado: email ${enrichment?.email || candidate.email || "no consta"}, teléfono ${enrichment?.phone || candidate.phone || "no consta"}, WhatsApp ${enrichment?.whatsapp || "no consta"}.
Resumen del análisis: ${enrichment?.summary || "sin enriquecimiento previo"}
Señales técnicas comprobadas: ${signalsText || "sin datos"}
Indicios detectados: ${opportunities.map((o) => o.label || o.titulo).join(", ") || "sin datos"}
Ausencias comprobadas: ${absences.map((a) => a.label).join(", ") || "ninguna comprobada"}
Auditoría manual: ${checklist.length ? checklist.map((c) => `${c.label}: ${c.checked ? "sí" : "no"}`).join("; ") : "sin auditoría"} ${audit?.notes ? `· Notas: ${audit.notes}` : ""}

Recomendaciones habituales del sector: ${(sector?.recommendations || []).join(" | ")}
Beneficios que destacamos siempre (todos): ${BENEFITS.map((b) => `${b.title}: ${b.text}`).join(" | ")}
Inversión orientativa: ${setupPrice} € de instalación (pago único) y ${monthlyPrice} €/mes de mantenimiento.

Estructura: saludo breve, diagnóstico honesto con lo observado, qué proponemos (3 o 4 puntos concretos), beneficios para el negocio, inversión, siguiente paso sin presión. Máximo 450 palabras, tono profesional y cercano, sin emojis. Cuando falte un dato escribe "no consta". Devuelve solo el texto de la propuesta.`;

    const suggested = [...new Set((sector?.recommendations || []).map(String))].slice(0, 3);
    const content = LOCAL_MODE ? [
      "Hola, equipo de " + candidate.name + ":",
      "Nos gustaría valorar con vosotros posibles mejoras digitales. " + (enrichment?.summary || "Todavía no hemos verificado vuestra presencia digital."),
      "Proponemos revisar " + (suggested.length ? suggested.join("; ") : "la web, la atención al cliente y las tareas repetitivas") + ". La propuesta se ajustará a lo que confirmemos en una conversación.",
      "El objetivo es facilitar el contacto, ahorrar tareas manuales y mejorar la atención, sin garantizar resultados.",
      "Inversión orientativa: " + setupPrice + " € de instalación y " + monthlyPrice + " €/mes de mantenimiento.",
      "¿Os interesaría una breve conversación para valorar si encaja con vuestras necesidades?",
    ].join("\n\n") : await base44.asServiceRole.integrations.Core.InvokeLLM({ prompt });

    const proposal = await base44.entities.Proposal.create({
      candidate_id: candidate.id,
      business_name: candidate.name,
      content: String(content || "").trim(),
      setup_price: setupPrice,
      monthly_price: monthlyPrice,
      status: "borrador",
    });

    await base44.entities.Activity.create({
      candidate_id: candidate.id,
      business_name: candidate.name,
      type: "propuesta",
      detail: `Borrador de propuesta generado (${setupPrice} € + ${monthlyPrice} €/mes)`,
    });

    return proposal;
  });
