import assert from "node:assert/strict";
import test from "node:test";
import { enlaceWeb, exportarWeb, guardarVersion, nuevaWeb, validarWeb } from "../src/lib/oficina/editor-web.js";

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
