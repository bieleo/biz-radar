import { disenios, fuenteFoto, validarVisual, visualSalon, visualVacio } from "./web-media.js";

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
    disenio: { type: "string", enum: Object.keys(disenios) },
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

export function validarWeb(input, { propuesta = false, aceptarVisual = true } = {}) {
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
    disenio: Object.hasOwn(disenios, input.disenio) ? input.disenio : "editorial",
    visual: aceptarVisual ? validarVisual(input.visual) : visualVacio(),
    secciones: input.secciones.map(s => {
      if (!s || !tipos.includes(s.tipo)) throw new Error("Hay una sección con un tipo desconocido.");
      return { tipo: s.tipo, nombre: texto(s.nombre, limites.nombre), texto: texto(s.texto, limites.texto) };
    }),
  };
}

export const nuevaWeb = () => ({
  titulo: "", intro: "", boton: "", enlace: "", tema: "claro", disenio: "editorial", visual: visualVacio(),
  secciones: [{ tipo: "Servicios", nombre: "Servicios", texto: "" }],
});

export const plantillaPeluqueria = () => ({
  titulo: "Tu peluquería", intro: "Un espacio para cuidar tu pelo y renovar tu estilo. Descubre nuestros servicios y pide tu próxima cita.",
  boton: "Reservar cita", enlace: "", tema: "claro", disenio: "editorial", visual: visualSalon(),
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
const creditoHTML = foto => {
  const c = foto.credito;
  if (!c) return foto.id || foto.generada ? '<figcaption>Imagen ilustrativa</figcaption>' : "";
  return '<figcaption>Imagen ilustrativa: <a href="' + escape(c.fuente) + '">' + escape(c.titulo) + '</a> · ' +
    escape(c.autor) + ' · <a href="' + escape(c.licencia) + '">' + escape(c.nombre) +
    '</a> · optimizada y encuadrada para la web</figcaption>';
};
const fotoHTML = (foto, portada = false) => '<figure><img ' + (portada ? '' : 'loading="lazy" ') + 'src="' +
  escape(fuenteFoto(foto)) + '" alt="' + escape(foto.alt) + '">' +
  creditoHTML(foto) + '</figure>';

export function exportarWeb(pagina, { vistaPrevia = false } = {}) {
  const web = validarWeb(pagina);
  const t = temas[web.tema];
  const enlace = enlaceWeb(web.enlace);
  const titulo = escape(web.titulo.trim() || "Página sin título");
  const secciones = web.secciones.map((s, i) =>
    '<section class="card"><small>' + String(i + 1).padStart(2, "0") + ' / ' + escape(s.tipo) +
    "</small><h2>" + escape(s.nombre || s.tipo) + "</h2><p>" + escape(s.texto) + "</p></section>").join("");
  const boton = !web.boton.trim() ? "" : enlace
    ? vistaPrevia ? '<span class="cta">' + escape(web.boton) + "</span>" : '<a class="cta" href="' + escape(enlace) + '">' + escape(web.boton) + "</a>"
     : '<small class="pendiente">Botón pendiente de enlace: ' + escape(web.boton) + "</small>";
  const { portada, galeria } = web.visual;
  const galeriaHTML = galeria.length ? '<section class="galeria" id="galeria" aria-labelledby="galeria-titulo"><h2 id="galeria-titulo">Galería</h2><div class="fotos">' +
    galeria.map(foto => fotoHTML(foto)).join("") + "</div></section>" : "";
  const enlaceGaleria = galeria.length && !vistaPrevia ? '<a href="#galeria">Galería</a>' : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${titulo}</title><style>
:root{--fondo:${t.fondo};--texto:${t.texto};--acento:${t.acento};--tarjeta:${t.tarjeta}}
*{box-sizing:border-box}body{margin:0;font:1rem/1.6 system-ui,sans-serif;background:var(--fondo);color:var(--texto)}
main,footer,.barra{width:min(calc(100% - 2rem),74rem);margin:auto} .barra{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:1.05rem 0;border-bottom:1px solid currentColor}
.marca{font-family:Georgia,serif;font-weight:700;overflow-wrap:anywhere}.barra a{color:inherit}.hero{padding:clamp(2rem,5vw,5rem) 0;display:grid;align-items:center;gap:clamp(1.25rem,4vw,4rem)}
.hero.con-foto.editorial{grid-template-columns:1fr 1fr}.hero.escaparate{text-align:center}.hero.escaparate p{margin-inline:auto}.hero.escaparate img{aspect-ratio:2.4;max-height:34rem}
h1,h2{font-family:Georgia,serif;font-weight:500;line-height:1.04;overflow-wrap:anywhere}h1{font-size:clamp(2.8rem,8vw,7.3rem);margin:0 0 .25em;letter-spacing:-.055em}h2{font-size:clamp(1.5rem,3vw,2.4rem);margin:.35em 0}
p{white-space:pre-wrap;overflow-wrap:anywhere;margin:.85em 0}.hero p{max-width:39ch;font-size:clamp(1.05rem,2vw,1.35rem)}small{color:var(--acento);letter-spacing:.045em}
.cta{display:inline-block;background:var(--acento);color:var(--fondo);padding:.75rem 1.25rem;border-radius:999px;font-weight:700;text-decoration:none}.cta:focus-visible,.barra a:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.pendiente{display:inline-block;padding:.5rem .85rem;border:1px dashed currentColor;border-radius:999px}
.grid,.fotos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem}
.card{background:var(--tarjeta);border-radius:.9rem;padding:clamp(1.1rem,3vw,2rem);border-top:2px solid var(--acento)}
figure{margin:0}img{display:block;width:100%;object-fit:cover;aspect-ratio:4/3;background:var(--tarjeta);border-radius:.9rem}
.hero.editorial img{aspect-ratio:1.15}.fotos img{aspect-ratio:4/3}figcaption a{color:inherit}figcaption{font-size:.77rem;margin:.35rem 0;color:var(--acento)}
.galeria{margin:clamp(2rem,6vw,5rem) 0}footer{margin-top:3rem;padding:1.2rem 0;border-top:1px solid currentColor;font-size:.85rem}
@media(max-width:640px){.hero.con-foto.editorial{grid-template-columns:1fr}.hero.escaparate img{aspect-ratio:4/3}}
</style></head><body><header class="barra"><span class="marca">${titulo}</span>${enlaceGaleria}</header><main><div class="hero ${web.disenio}${portada ? " con-foto" : ""}"><div><h1>${titulo}</h1><p>${escape(web.intro)}</p>${boton}</div>${portada ? fotoHTML(portada, true) : ""}</div><div class="grid">${secciones}</div>${galeriaHTML}</main><footer>${titulo}</footer></body></html>`;
}


