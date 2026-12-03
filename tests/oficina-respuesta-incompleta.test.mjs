import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { officeMiddleware } from "../local-office.js";
import { ejecutarEncargo, MotorNoDisponible } from "../src/components/oficina/encargos.js";
import { exportarWeb, plantillaPeluqueria, validarWeb } from "../src/lib/oficina/editor-web.js";

const completo = content => ({ done: true, done_reason: "stop", message: { content } });
const cortado = { done: true, done_reason: "length", message: { content: '{"a medias":' } };
const pieza = JSON.stringify({ titulo: "Peluquería", bloques: [{ titulo: "Servicios", texto: "Corte y peinado." }], llamada: "Reservar cita" });
const salidaWeb = JSON.stringify({ entrega: "", problema: "", siguientePaso: "", pieza: JSON.parse(pieza) });
const tareaLegal = { agente: "legal", encargo: "Revisar texto", entrega: "Revisión guardada" };
const tareaWeb = { agente: "webs", encargo: "Crear borrador de web con reservas", entrega: "" };
const objetivo = "Crea una web con reservas para una peluquería";

async function oficina(t, respuestas) {
  const root = await mkdtemp(join(tmpdir(), "bizradar-oficina-test-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  await mkdir(join(root, ".codex", "agents"), { recursive: true });
  for (const id of ["webs", "legal"]) {
    await writeFile(join(root, ".codex", "agents", id + ".toml"),
      `name = "${id}"\ndescription = "Especialista"\ndeveloper_instructions = """Haz un borrador."""\n`);
  }
  const llamadas = [];
  const fetchImpl = async (url, opts) => {
    if (url.endsWith("/tags")) return Response.json({ models: [{ name: "qwen3:4b", size: 1 }] });
    if (url.endsWith("/show")) return Response.json({ details: { format: "gguf" }, capabilities: ["completion"] });
    assert.ok(url.endsWith("/chat"));
    llamadas.push(JSON.parse(opts.body));
    const data = respuestas[llamadas.length - 1];
    return data ? Response.json(data) : new Response(null, { status: 500 });
  };
  const middleware = officeMiddleware({ root, fetchImpl, preferred: "qwen3:4b" });
  const server = createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end(); }));
  server.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const solicitar = async (accion, payload, signal) => {
    const r = await fetch(origin + "/api/oficina/" + accion, {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(payload), signal,
    });
    const data = await r.json();
    if (!r.ok) throw new MotorNoDisponible(data.error);
    return data;
  };
  return { solicitar, llamadas };
}

async function continuar(solicitar, estado) {
  let final;
  await ejecutarEncargo(estado ?? { objetivo, estado: "bloqueado", tareas: [tareaLegal, tareaWeb] }, {
    solicitar, registrar: job => { final = job; }, actividad: () => {}, agentes: new Set(["legal", "webs"]),
    signal: new AbortController().signal, preferencias: () => "",
  });
  return final;
}

test("un corte en Webs se reintenta una vez y conserva la entrega legal", async t => {
  const { solicitar, llamadas } = await oficina(t, [cortado, completo(salidaWeb)]);
  const final = await continuar(solicitar);
  assert.equal(final.estado, "completo", final.error);
  assert.equal(final.tareas[0].entrega, tareaLegal.entrega);
  assert.equal(final.tareas[1].entrega, pieza);
  assert.equal(llamadas.length, 2);
  assert.match(llamadas[1].messages[0].content, /Entrega lo mínimo útil para ESTE paso/);
  assert.deepEqual(llamadas[0].messages[1], llamadas[1].messages[1]);
  assert.match(llamadas[1].messages[1].content, /Revisión guardada/);
});

test("si se corta dos veces, no entrega contenido parcial y se puede continuar", async t => {
  const { solicitar, llamadas } = await oficina(t, [cortado, cortado, completo(salidaWeb)]);
  const detenido = await continuar(solicitar);
  assert.equal(detenido.estado, "bloqueado", detenido.error);
  assert.match(detenido.tareas[1].problema, /respuesta incompleta en dos intentos/);
  assert.equal(detenido.tareas[0].entrega, tareaLegal.entrega);
  assert.equal(detenido.tareas[1].entrega, "");
  assert.equal(detenido.borradorLocal.pagina.boton, "Reservar cita");
  assert.equal(detenido.borradorLocal.pagina.enlace, "");
  assert.equal(llamadas.length, 2);
  const reparado = await continuar(solicitar, detenido);
  assert.equal(reparado.estado, "completo", reparado.error);
  assert.equal(llamadas.length, 3);
});

test("el editor también reintenta y valida el borrador estructurado", async t => {
  const { solicitar, llamadas } = await oficina(t, [completo(""), completo(JSON.stringify(plantillaPeluqueria()))]);
  const result = await solicitar("editor-web", { objetivo, base: null });
  assert.equal(result.pagina.boton, "Reservar cita");
  assert.equal(result.pagina.enlace, "");
  assert.deepEqual(llamadas[0].format, llamadas[1].format);
});

test("la plantilla se puede editar, pero el botón no navega hasta añadir una URL", () => {
  const plantilla = validarWeb(plantillaPeluqueria());
  const html = exportarWeb(plantilla);
  assert.match(html, /Botón pendiente de enlace: Reservar cita/);
  assert.doesNotMatch(html, /<a[^>]*href="(?!#galeria")|<form/);
  const enlazada = exportarWeb({ ...plantilla, enlace: "https://example.test/agenda" });
  assert.match(enlazada, /href="https:\/\/example.test\/agenda"/);
});

