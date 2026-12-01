export function formatDate(value, withTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function normalizeUrl(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw.replace(/^\/+/, "")}`;
}

export function displayUrl(value) {
  return String(value || "")
    .replace(/^https?:\/\//i, "")
    .replace(/\/$/, "");
}

export function mapsUrl(candidate) {
  const query = encodeURIComponent(
    [candidate?.name, candidate?.address, "Barcelona"].filter(Boolean).join(", "),
  );
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function whatsappUrl(phone, businessName) {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  const withPrefix = digits.startsWith("34") ? digits : `34${digits}`;
  const text = encodeURIComponent(
    `Hola${businessName ? ` ${businessName}` : ""}, os escribo desde un estudio de IA y automatización de Barcelona.`,
  );
  return `https://wa.me/${withPrefix}?text=${text}`;
}

export function telUrl(phone) {
  return `tel:${String(phone || "").replace(/[^\d+]/g, "")}`;
}

export function dedupeKey(name, address) {
  const normalize = (value) =>
    String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\b(s\.?l\.?|s\.?a\.?|s\.?c\.?p\.?|cb)\b/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `${normalize(name)}|${normalize(address)}`;
}