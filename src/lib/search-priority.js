// Triage before a web audit. Unknown fields are not confirmed absences.
export const normalizeName = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function publicEmail(value) {
  return String(value || "").split(";").map(v => v.trim()).find(v => /^[a-z0-9.!#$%&'*+/=_~^{}|-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(v) && v.length <= 254) || "";
}
export function preliminary(item) {
  const hasWeb = Boolean(String(item.website || "").trim());
  const directoryOnly = ["censo_municipal", "directorio_restaurantes"].includes(item.source) && !item.matched_in?.includes("OpenStreetMap");
  // Municipal census never publishes web; do not reward that missing field as if verified.
  const score = hasWeb ? 25 : directoryOnly ? 45 : 65;
  const reason = hasWeb ? "Web publicada: comprobar reservas, chat y automatización."
    : directoryOnly ? "El directorio consultado no informa de webs; comprobar presencia digital."
    : "Web no registrada en la fuente; posible oportunidad, pendiente de verificar.";
  return { score, reason };
}
export function rankBusinesses(items) {
  return [...items].sort((a,b)=>preliminary(b).score-preliminary(a).score || Number(Boolean(publicEmail(b.email)))-Number(Boolean(publicEmail(a.email))) || Number(Boolean(b.phone))-Number(Boolean(a.phone)) || (b.confidence||0)-(a.confidence||0) || a.name.localeCompare(b.name,"es"));
}
export function sameLocation(a,b) {
  if (a.source === b.source && a.external_id && a.external_id === b.external_id) return true;
  if (!normalizeName(a.name) || normalizeName(a.name)!==normalizeName(b.name)) return false;
  const street = v => normalizeName(String(v||"").split(",")[0]);
  const sa=street(a.address), sb=street(b.address);
  if (sa && sb && /\d/.test(sa) && /\d/.test(sb) && sa!==sb) return false;
  if (![a.lat,a.lng,b.lat,b.lng].every(Number.isFinite)) return false;
  return Math.hypot((a.lat-b.lat)*111000,(a.lng-b.lng)*84000)<45;
}
export function mergeBusinesses(groups) {
  const buckets=new Map(), out=[];
  for (const [label,items] of groups) for (const item of items) {
    const key=normalizeName(item.name); if (!key) continue;
    const candidates=buckets.get(key)||[];
    const match=candidates.find(x=>sameLocation(x,item));
    if (!match) {
      const next={...item,matched_in:[label]};
      candidates.push(next); buckets.set(key,candidates); out.push(next); continue;
    }
    for (const field of ["address","phone","website","email"]) if (!match[field] && item[field]) match[field]=item[field];
    match.confidence=Math.max(match.confidence||0,item.confidence||0);
    match.matched_in=[...new Set([...match.matched_in,label])];
    if (match.matched_in.length>1) match.source_label=match.matched_in.join(" + ");
  }
  return rankBusinesses(out);
}
