const entradas = {
  peluqueria: ["Peluquería", /\b(?:peluquerias?|salon de belleza|salon capilar)\b/, ["hair salon interior", "hairdressing scissors"]],
  barberia: ["Barbería", /\bbarberias?\b/, ["barbershop interior", "barber tools"]],
  cafeteria: ["Cafetería", /\b(?:cafeterias?|coffee shop)\b/, ["coffee shop interior", "cappuccino cup"]],
  pasteleria: ["Pastelería o panadería", /\b(?:panaderias?|pastelerias?)\b/, ["artisan bakery bread", "pastry display"]],
  floristeria: ["Floristería", /\bfloristerias?\b/, ["flower shop interior", "flower bouquet"]],
  pizzeria: ["Pizzería", /\bpizzerias?\b/, ["pizza oven", "margherita pizza"]],
  restaurante: ["Restaurante", /\brestaurantes?\b/, ["restaurant dining room interior", "restaurant table setting"]],
  yoga: ["Yoga", /\byoga\b/, ["yoga studio interior", "yoga mat"]],
};
const mapa = Object.freeze(entradas);
export const sectoresFotos = Object.freeze(Object.fromEntries(Object.entries(mapa).map(([id, [label]]) => [id, label])));
export function sectorFotos(texto) {
  const clean = String(texto ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (/\b(?:sin (?:buscar|internet)|genera (?:todas las|todas mis) (?:imagenes|fotos)|solo (?:imagenes|fotos) generadas)\b/.test(clean)) return "";
  return Object.keys(mapa).find(id => mapa[id][1].test(clean)) ?? "";
}
export function temaFotoValido(texto) {
  if (typeof texto !== "string") return "";
  const t = texto.trim().replace(/ +/g, " ");
  return t.length >= 4 && t.length <= 60 && /^[\p{L}\p{M}][\p{L}\p{M} '-]*[\p{L}\p{M}]$/u.test(t) ? t : "";
}

export function temaFotoSolicitado(objetivo) {
  return temaFotoValido(String(objetivo ?? "").match(/^Fotos p[úu]blicas:\s*([^\r\n]+)$/im)?.[1]);
}

export function consultaFoto(sector, formato, tema = "") {
  if (!["portada", "galeria"].includes(formato)) return "";
  if (tema) return temaFotoValido(tema);
  if (typeof sector !== "string" || !Object.hasOwn(mapa, sector)) return "";
  return mapa[sector][2][formato === "portada" ? 0 : 1];
}

export function creditosFoto(value) {
  if (!value || ["titulo", "autor"].some(key => typeof value[key] !== "string" ||
      !value[key].trim() || value[key].length > 260)) return null;
  try {
    const fuente = new URL(value.fuente);
    const licencia = new URL(value.licencia);
    if (fuente.origin !== "https://commons.wikimedia.org" ||
        !/^\/wiki\/File:[^/]+$/u.test(fuente.pathname) ||
        fuente.username || fuente.password || fuente.search || fuente.hash ||
        licencia.origin !== "https://creativecommons.org" ||
        licencia.username || licencia.password || licencia.search || licencia.hash) return null;
    const cc = licencia.pathname.match(/^\/licenses\/(by|by-sa)\/(2\.0|2\.5|3\.0|4\.0)\/?$/);
    const cero = /^\/publicdomain\/zero\/1\.0\/?$/.test(licencia.pathname);
    if (!cc && !cero) return null;
    return {
      titulo: value.titulo.trim(), autor: value.autor.trim(), fuente: fuente.href,
      licencia: licencia.href, nombre: cero ? "CC0 1.0" : `CC ${cc[1].toUpperCase()} ${cc[2]}`,
    };
  } catch { return null; }
}
