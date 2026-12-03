export const maxConsultaPublica = 160;

export function consultaPublicaValida(valor) {
  if (typeof valor !== "string" || valor.length > maxConsultaPublica || /[\u0000-\u001f\u007f]/u.test(valor)) return "";
  const consulta = valor.trim().replace(/\s+/g," ");
  // A deliberately public topic, not a pasted record, URL, contact or credential.
  if (consulta.length < 3 || !/^[\p{L}\p{N} ,.'’()¿?%-]+$/u.test(consulta) ||
      /(?:\d[\s.-]*){8,}|\b(?:api[\s-]*key|bearer|password|contrase(?:ñ|n)a|secreto|secret key|token de acceso)\b/i.test(consulta) ||
      /\b(?:www\.|[^ ]+\.(?:local|com|net|org|es)\b)/i.test(consulta)) return "";
  return consulta;
}

// This is an explicit opt-in syntax; no free-form project or notebook is sent out.
export function consultaSolicitada(objetivo) {
  if (typeof objetivo !== "string") return "";
  const linea = objetivo.match(/^(?:busca(?:me)?|investiga|consulta) (?:en (?:internet|la web)|fuentes p[uú]blicas)\s*:[ \t]*([^\r\n]+)/imu);
  return consultaPublicaValida(linea?.[1]);
}

export function linkPublico(valor) {
  try {
    if (typeof valor !== "string" || valor.length > 420) return "";
    const u = new URL(valor);
    // Links are presented to the person only; the app never follows them.
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.username || u.password || u.port ||
        !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(host) ||
        /\.(?:local|lan|internal|test|invalid)$/.test(host)) return "";
    return u.href;
  } catch { return ""; }
}

export function fuentesValidas(lista) {
  if (!Array.isArray(lista)) return [];
  const usadas = new Set();
  return lista.slice(0, 20).flatMap(f => {
    const url = linkPublico(f?.url);
    const titulo = typeof f?.titulo === "string" ? f.titulo.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 150) : "";
    if (!url || !titulo || usadas.has(url)) return [];
    usadas.add(url);
    return [{ titulo, url }];
  }).slice(0, 5);
}

export function resumirFuentes(lista) {
  return fuentesValidas(lista).map(f => f.titulo + " | " + f.url).join("\n");
}
