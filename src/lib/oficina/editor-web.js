export const temas = {
  claro: { nombre: "Claro", fondo: "#faf9f6", texto: "#211c18", acento: "#783b1d", tarjeta: "#fff" },
  oscuro: { nombre: "Oscuro", fondo: "#171721", texto: "#f8f6ff", acento: "#e5b7ff", tarjeta: "#242434" },
  verde: { nombre: "Verde natural", fondo: "#f1f8f4", texto: "#16362a", acento: "#216747", tarjeta: "#fff" },
  rosa: { nombre: "Rosa suave", fondo: "#fff5f7", texto: "#451b2b", acento: "#9b3257", tarjeta: "#fff" },
};
export const tipos = ["Presentación", "Servicios", "Precios", "Preguntas frecuentes", "Contacto", "Texto libre"];
export const limites = { titulo: 100, intro: 400, boton: 60, enlace: 300, secciones: 8, nombre: 100, texto: 650 };
const esquemaTexto = maxLength => ({ type: "string", maxLength });
export const esquemaWeb = {
  type: "object", additionalProperties: false, required: ["titulo", "intro", "boton", "tema", "secciones"],
  properties: {
    titulo: esquemaTexto(limites.titulo), intro: esquemaTexto(limites.intro), boton: esquemaTexto(limites.boton),
    tema: { type: "string", enum: Object.keys(temas) },
    secciones: {
      type: "array", maxItems: limites.secciones, items: {
        type: "object", additionalProperties: false, required: ["tipo", "nombre", "texto"],
        properties: { tipo: { type: "string", enum: tipos }, nombre: esquemaTexto(limites.nombre), texto: esquemaTexto(limites.texto) },
      },
    },
  },
};

export function enlaceWeb(value) {
  if (typeof value !== "string" || value.length > limites.enlace) return "";
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

export function validarWeb(input, { propuesta = false } = {}) {
  const texto = (value, max) => {
    if (typeof value !== "string" || value.length > max) throw new Error("Un texto de la página está incompleto o es demasiado largo.");
    return value;
  };
  if (!input || !Object.hasOwn(temas, input.tema) || !Array.isArray(input.secciones) || input.secciones.length > limites.secciones) {
    throw new Error("La estructura de la página no es válida.");
  }
  const titulo = texto(input.titulo, limites.titulo);
  if (propuesta && !titulo.trim()) throw new Error("La propuesta no incluye título.");
  const enlace = propuesta ? "" : texto(input.enlace ?? "", limites.enlace);
  return {
    titulo, intro: texto(input.intro, limites.intro), boton: texto(input.boton, limites.boton),
    enlace, tema: input.tema,
    secciones: input.secciones.map(s => {
      if (!s || !tipos.includes(s.tipo)) throw new Error("Hay una sección con un tipo desconocido.");
      return { tipo: s.tipo, nombre: texto(s.nombre, limites.nombre), texto: texto(s.texto, limites.texto) };
    }),
  };
}

export const nuevaWeb = () => ({
  titulo: "", intro: "", boton: "", enlace: "", tema: "claro",
  secciones: [{ tipo: "Servicios", nombre: "Servicios", texto: "" }],
});

export const plantillaPeluqueria = () => ({
  titulo: "Tu peluquería", intro: "Un espacio para cuidar tu pelo y renovar tu estilo. Descubre nuestros servicios y pide tu próxima cita.",
  boton: "Reservar cita", enlace: "", tema: "claro",
  secciones: [
    { tipo: "Servicios", nombre: "Corte y peinado", texto: "Desde un repaso hasta un cambio de look." },
    { tipo: "Servicios", nombre: "Color y cuidado", texto: "Consulta las opciones de color y los tratamientos disponibles." },
  ],
});

export const limiteVersiones = 12;
export function guardarVersion(proyecto, pagina) {
  const siguiente = validarWeb(pagina);
  if (JSON.stringify(proyecto.pagina) === JSON.stringify(siguiente)) return proyecto;
  return { ...proyecto, pagina: siguiente, anteriores: [proyecto.pagina, ...proyecto.anteriores].slice(0, limiteVersiones) };
}

const escape = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function exportarWeb(pagina, { vistaPrevia = false } = {}) {
  const web = validarWeb(pagina);
  const t = temas[web.tema];
  const enlace = enlaceWeb(web.enlace);
  const titulo = escape(web.titulo.trim() || "Página sin título");
  const secciones = web.secciones.map(s =>
    "<section><small>" + escape(s.tipo) + "</small><h2>" + escape(s.nombre || s.tipo) + "</h2><p>" + escape(s.texto) + "</p></section>").join("");
  const boton = !web.boton.trim() ? "" : enlace
    ? vistaPrevia ? '<span class="cta">' + escape(web.boton) + "</span>" : '<a href="' + escape(enlace) + '">' + escape(web.boton) + "</a>"
    : "<small>Botón pendiente de enlace: " + escape(web.boton) + "</small>";
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>' +
    titulo + "</title><style>" +
    "body{margin:0;font:1rem/1.6 system-ui,sans-serif;background:" + t.fondo + ";color:" + t.texto +
    "}main{width:min(90%,68rem);margin:auto;padding:2.5rem 0}header{margin-bottom:2rem}h1{font-size:clamp(2rem,7vw,4.2rem);line-height:1.04;margin:.4em 0;overflow-wrap:anywhere}h2{line-height:1.2;overflow-wrap:anywhere}p{white-space:pre-wrap;overflow-wrap:anywhere}small{color:" + t.acento +
    "}a,.cta{display:inline-block;border:2px solid currentColor;color:" + t.acento + ";padding:.45rem .8rem;border-radius:.5rem}section{border-radius:1rem;padding:1.2rem;background:" + t.tarjeta +
    "}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem}</style></head><body><main><header><h1>" +
    titulo + "</h1><p>" + escape(web.intro) + "</p>" + boton + "</header><div class=\"grid\">" + secciones + "</div></main></body></html>";
}
