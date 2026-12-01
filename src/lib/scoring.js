// Estados de señal: la falta de información nunca se trata como ausencia comprobada.
export const SIGNAL_STATES = {
  presente: { label: "Presente", tone: "green", text: "Comprobado en la web del negocio" },
  ausente: { label: "Ausente", tone: "red", text: "Comprobado: no aparece en la web" },
  no_detectado: { label: "No detectado", tone: "amber", text: "Revisado sin resultado concluyente" },
  sin_datos: { label: "Sin datos", tone: "gray", text: "No se pudo comprobar" },
};

export function signalState(state) {
  return SIGNAL_STATES[state] || SIGNAL_STATES.sin_datos;
}

export const SIGNAL_KEYS = [
  { key: "https", label: "HTTPS" },
  { key: "viewport", label: "Adaptada a móvil" },
  { key: "chat", label: "Chat o asistente" },
  { key: "forms", label: "Formulario de contacto" },
  { key: "booking", label: "Reserva o cita online" },
  { key: "whatsapp", label: "WhatsApp" },
];

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Puntuación explicable 0-100 de oportunidad preliminar.
 * Cada punto se justifica con una señal y su estado. Sin datos no suma.
 */
export function computeOpportunity({ website, phone, email, signals = {}, socials = {} }) {
  const breakdown = [];
  const add = (key, label, opportunity, points, state, detail) => {
    breakdown.push({ key, label, opportunity, points, state, detail });
  };

  add("base", "Punto de partida", "Punto de partida", 25, "sin_datos", "Base fija de toda ficha");
  add(
    "web",
    website ? "Web publicada en la fuente" : "Web no publicada en la fuente",
    "Web no registrada en la fuente",
    website ? 0 : 18,
    website ? "presente" : "no_detectado",
    website
      ? "La fuente publica una web: hay que revisar su estado real."
      : "No consta web en la fuente. Es un indicio, no una ausencia comprobada.",
  );

  if (website) {
    const s = (k) => signals[k] || { state: "sin_datos" };
    add("https", "HTTPS", "Web sin conexión segura", s("https").state === "ausente" ? 12 : 0, s("https").state, "Conexión segura del sitio");
    add(
      "viewport",
      "Adaptación a móvil",
      "Web no adaptada a móvil",
      s("viewport").state === "ausente" ? 16 : 0,
      s("viewport").state,
      "Etiqueta viewport para móvil",
    );
    add(
      "booking",
      "Reserva o cita online",
      "Sin reserva o cita online",
      s("booking").state === "ausente" ? 14 : s("booking").state === "no_detectado" ? 7 : 0,
      s("booking").state,
      "Sistema de reservas detectado en la web",
    );
    add(
      "chat",
      "Chat o asistente",
      "Sin chat ni asistente",
      s("chat").state === "ausente" ? 10 : s("chat").state === "no_detectado" ? 5 : 0,
      s("chat").state,
      "Widget de conversación en el sitio",
    );
    add(
      "forms",
      "Formulario de contacto",
      "Sin formulario de contacto",
      s("forms").state === "ausente" ? 8 : s("forms").state === "no_detectado" ? 4 : 0,
      s("forms").state,
      "Formulario en la web",
    );
    add(
      "whatsapp",
      "WhatsApp en la web",
      "Sin WhatsApp visible",
      s("whatsapp").state === "ausente" ? 6 : s("whatsapp").state === "no_detectado" ? 3 : 0,
      s("whatsapp").state,
      "Enlace de WhatsApp en la web",
    );
  }

  const socialCount = Object.values(socials).filter(Boolean).length;
  add(
    "social",
    "Presencia en redes",
    "Sin redes sociales enlazadas",
    socialCount ? -6 : 4,
    socialCount ? "presente" : "no_detectado",
    socialCount ? `${socialCount} red(es) enlazadas desde la web` : "No se enlazan redes desde la web",
  );

  add(
    "email",
    "Email localizado",
    "Email no localizado",
    email ? 0 : 5,
    email ? "presente" : "no_detectado",
    email ? "Hay vía de contacto escrita" : "Solo se puede contactar por teléfono o formulario",
  );

  add(
    "phone",
    "Teléfono publicado",
    "Teléfono no publicado",
    phone ? 0 : 6,
    phone ? "presente" : "no_detectado",
    phone ? "La atención es principalmente telefónica" : "Sin teléfono en la fuente",
  );

  const score = clamp(breakdown.reduce((acc, item) => acc + item.points, 0));
  const positives = breakdown.filter((b) => b.points > 0).sort((a, b) => b.points - a.points);
  const opportunities = positives.map((b) => ({ label: b.opportunity, detail: b.detail, points: b.points }));
  const absences = breakdown
    .filter((b) => b.state === "ausente")
    .map((b) => ({ label: b.label, detail: b.detail }));

  const summary = positives.length
    ? `Oportunidad ${score}/100: ${positives
        .slice(0, 3)
        .map((b) => b.opportunity.toLowerCase())
        .join(", ")}.`
    : "Sin indicios suficientes: el negocio ya cubre las señales analizadas.";

  return { score, breakdown, opportunities, absences, summary };
}

export function scoreTone(score) {
  if (score >= 70) return { label: "Alta", className: "bg-teal-100 text-teal-800" };
  if (score >= 45) return { label: "Media", className: "bg-amber-100 text-amber-800" };
  return { label: "Baja", className: "bg-slate-100 text-slate-600" };
}