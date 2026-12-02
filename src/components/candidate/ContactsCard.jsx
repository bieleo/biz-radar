import { Mail, Phone, MessageCircle, Globe, MapPin, CalendarCheck, Instagram, Linkedin } from "lucide-react";
import { parseJson } from "@/lib/parse";
import { publicEmail } from "@/lib/search-priority";
import { displayUrl } from "@/lib/format";

function Row({ icon: Icon, label, value, href, provenance }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border py-2 last:border-0">
      <span className="flex min-w-0 items-start gap-2 text-xs text-muted-foreground">
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0">
          <span className="block text-[10px] uppercase tracking-wide">{label}</span>
          {value ? (
            href ? (
              <a href={href} target="_blank" rel="noreferrer noopener" className="block truncate text-sm text-[#0F766E] hover:underline">
                {value}
              </a>
            ) : (
              <span className="block truncate text-sm text-primary">{value}</span>
            )
          ) : (
            <span className="block text-sm italic text-muted-foreground/70">No consta</span>
          )}
        </span>
      </span>
      {value && provenance && (
        <span className="shrink-0 text-right text-[10px] leading-tight text-muted-foreground">
          {provenance.source}
          <br />
          {provenance.confidence}% conf.
        </span>
      )}
    </div>
  );
}

export function ContactsCard({ candidate, enrichment }) {
  const provenance = parseJson(enrichment?.provenance, {});
  const phone = enrichment?.phone || candidate.phone;
  const email = publicEmail(enrichment?.email) || publicEmail(candidate.email);

  return (
    <section className="panel p-5">
      <h2 className="font-heading text-base font-semibold text-primary">Contacto y procedencia</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Solo datos publicados. Cada dato indica de dónde sale y con qué confianza.
      </p>
      <div className="mt-2">
        <Row icon={Mail} label="Email" value={email} href={email ? `mailto:${email}` : null} provenance={provenance.email || (email && email === candidate.email ? {source:candidate.source_label || "Fuente original",confidence:candidate.confidence} : null)} />
        <Row icon={Phone} label="Teléfono" value={phone} href={phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : null} provenance={provenance.phone || provenance.phone_source} />
        <Row
          icon={MessageCircle}
          label="WhatsApp"
          value={enrichment?.whatsapp ? `+${enrichment.whatsapp}` : ""}
          href={enrichment?.whatsapp ? `https://wa.me/${enrichment.whatsapp}` : null}
          provenance={provenance.whatsapp}
        />
        <Row
          icon={Globe}
          label="Web"
          value={enrichment?.final_url ? displayUrl(enrichment.final_url) : displayUrl(candidate.website)}
          href={enrichment?.final_url || candidate.website}
          provenance={provenance.website}
        />
        <Row
          icon={CalendarCheck}
          label="Reservas"
          value={enrichment?.booking_provider || (enrichment?.booking_url ? displayUrl(enrichment.booking_url) : "")}
          href={enrichment?.booking_url || null}
          provenance={provenance.booking_url}
        />
        <Row icon={MapPin} label="Google Maps" value={enrichment?.google_maps_url ? "Abrir ficha en Maps" : ""} href={enrichment?.google_maps_url || null} provenance={provenance.google_maps_url} />
        <Row icon={Instagram} label="Instagram" value={enrichment?.instagram ? displayUrl(enrichment.instagram) : ""} href={enrichment?.instagram || null} provenance={provenance.instagram} />
        <Row icon={Linkedin} label="LinkedIn" value={enrichment?.linkedin ? displayUrl(enrichment.linkedin) : ""} href={enrichment?.linkedin || null} provenance={provenance.linkedin} />
      </div>
    </section>
  );
}