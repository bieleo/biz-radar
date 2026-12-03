import assert from "node:assert/strict";
import test from "node:test";
import { enlaceWeb, exportarWeb, guardarVersion, nuevaWeb, validarWeb } from "../src/lib/oficina/editor-web.js";

import { visualDelEncargo } from "../src/lib/oficina/web-media.js";
test("guarda los cambios manuales y permite recuperar la versión anterior", () => {
  const antes = { id: "salon", pagina: { ...nuevaWeb(), titulo: "Salón" }, anteriores: [] };
  const manual = { ...antes.pagina, intro: "Manicura disponible." };
  const ai = { ...manual, titulo: "Bienvenida al salón" };
  const siguiente = guardarVersion(guardarVersion(antes, manual), ai);
  assert.deepEqual(siguiente.anteriores, [manual, antes.pagina]);
  const restaurado = guardarVersion(siguiente, siguiente.anteriores[0]);
  assert.deepEqual(restaurado.pagina, manual);
  assert.deepEqual(restaurado.anteriores[0], ai);
  assert.equal(guardarVersion(restaurado, manual), restaurado);
});

test("el archivo exportado conserva orden, estilo y solo incluye el enlace manual válido", () => {
  const web = { ...nuevaWeb(), tema: "verde", titulo: "Peluquería & manicura", intro: "<servicios>",
    enlace: "https://example.com/citas?a=1&b=2", boton: "Pedir cita",
    secciones: [{ tipo: "Servicios", nombre: "Corte", texto: "Muestra" }, { tipo: "Contacto", nombre: "Dónde", texto: "Sin datos" }] };
  const html = exportarWeb(web);
  assert.match(html, /Peluquería &amp; manicura/);
  assert.match(html, /&lt;servicios&gt;/);
  assert.match(html, /#f1f8f4/);
  assert.match(html, /href="https:\/\/example\.com\/citas\?a=1&amp;b=2"/);
  assert.ok(html.indexOf("Corte") < html.indexOf("Dónde"));
  assert.equal(enlaceWeb("http://example.com"), "");
  assert.match(exportarWeb({ ...web, enlace: "texto" }), /Botón pendiente de enlace/);
  assert.equal(validarWeb(web, { propuesta: true }).enlace, "");
});


test("una web de peluquería abre sin conexión con fotos etiquetadas y galería opcional", () => {
  const visual = visualDelEncargo("Crea una web para una peluquería con manicura");
  const html = exportarWeb({ ...nuevaWeb(), visual });
  assert.equal((html.match(/<img /g) ?? []).length, 4);
  assert.equal((html.match(/data:image\/webp;base64,UklGR/g) ?? []).length, 4);
  assert.match(html, /img-src data:/);
  assert.match(html, /Imagen ilustrativa/);
  assert.equal(visualDelEncargo("peluquería sin fotos").portada, null);
  assert.equal(visualDelEncargo("web de peluquería sin galería").galeria.length, 0);
  assert.equal(visualDelEncargo("web para una pizzería").portada, null);
});

test("valida medios sin aceptar enlaces ni imágenes del modelo y escapa el texto alternativo", () => {
  const original = { ...nuevaWeb(), titulo: "Salón", visual: { portada: { id: "salon", alt: '\'"><script>' }, galeria: [] } };
  assert.match(exportarWeb(original), /alt="&#39;&quot;&gt;&lt;script&gt;"/);
  assert.equal(validarWeb(original, { propuesta: true, aceptarVisual: false }).visual.portada, null);
  assert.throws(() => validarWeb({ ...original, visual: { portada: { datos: "https://example.com/foto", alt: "" }, galeria: [] } }));
  assert.throws(() => validarWeb({ ...original, visual: { portada: { datos: "data:image/svg+xml;base64,UklGRXX", alt: "" }, galeria: [] } }));
});

test("una página antigua sin fotos abre y los cambios de portada se pueden restaurar", () => {
  const { visual: _visual, disenio: _disenio, ...antigua } = nuevaWeb();
  const pagina = validarWeb(antigua);
  assert.equal(pagina.visual.portada, null);
  const conFoto = guardarVersion({ pagina, anteriores: [] }, { ...pagina, visual: visualDelEncargo("peluquería") });
  assert.equal(conFoto.pagina.visual.portada.id, "salon");
  assert.equal(guardarVersion(conFoto, conFoto.anteriores[0]).pagina.visual.portada, null);
});
