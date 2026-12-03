import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { fileURLToPath, URL } from "node:url";
import { Buffer } from "node:buffer";
import test from "node:test";
import { officeMiddleware } from "../local-office.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const tarea = { agente: "comercial", encargo: "Redacta una propuesta de captación." };
const objetivo = "Prepara una campaña para un salón.";

function harness(responses = {}) {
  const calls = [];
  const defaults = {
    tags: { models: [{ name: "test-local:4b", size: 4000 }] },
    show: { capabilities: ["completion"], details: { format: "gguf" } },
    chat: { done: true, message: { content: JSON.stringify({ tareas: [tarea] }) } },
  };
  const handle = officeMiddleware({ root, preferred: "", fetchImpl: async (url, init) => {
    assert.equal(new URL(url).origin, "http://127.0.0.1:11434");
    const endpoint = new URL(url).pathname.split("/").pop();
    calls.push({ endpoint, data: init.body && JSON.parse(init.body) });
    const response = { ...defaults, ...responses }[endpoint];
    if (response instanceof Error) throw response;
    return { ok: true, json: async () => response };
  } });
  async function send(action, body, overrides = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, {
      url: "/api/oficina/" + action, method: "POST",
      socket: { remoteAddress: "127.0.0.1" },
      headers: { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173", "content-type": "application/json" },
      ...overrides,
    });
    const res = new EventEmitter();
    Object.assign(res, { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } });
    await handle(req, res, () => assert.fail("Ruta inesperada"));
    return { status: res.statusCode, body: res.body };
  }
  return { send, calls };
}

test("reparte encargos usando los trece perfiles instalados y valida la respuesta estructurada", async () => {
  const { send, calls } = harness();
  assert.deepEqual(await send("plan", { objetivo }), { status: 200, body: { tareas: [tarea] } });
  assert.deepEqual(calls.map(call => call.endpoint), ["tags", "show", "chat"]);
  const chat = calls.at(-1).data;
  assert.equal(chat.format.properties.tareas.items.properties.agente.enum.length, 13);
  assert.ok(chat.format.properties.tareas.items.properties.agente.enum.includes("legal"));
  assert.equal(chat.model, "test-local:4b");
});

test("el diagnóstico verifica el modelo sin generar texto y solo acepta consultas del propio sitio", async () => {
  const { send, calls } = harness();
  const headers = { host: "127.0.0.1:5173", "sec-fetch-site": "same-origin" };
  assert.deepEqual(await send("estado", {}, { method: "GET", headers }), {
    status: 200, body: { modelo: "test-local:4b" },
  });
  assert.equal((await send("estado", {}, { method: "GET", headers: { ...headers, "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal((await send("estado", {}, { method: "GET", headers: { ...headers, origin: "http://otro.test" } })).status, 403);
  assert.deepEqual(calls.map(call => call.endpoint), ["tags", "show"]);
  const fueraDeLinea = harness({ tags: new Error("offline") });
  const respuesta = await fueraDeLinea.send("estado", {}, { method: "GET", headers });
  assert.equal(respuesta.status, 503);
  assert.match(respuesta.body.error, /Abre Ollama/);
});

test("la ejecución incluye el perfil real, preferencias y aportaciones anteriores en sus roles", async () => {
  const { send, calls } = harness({ chat: { done: true, message: { content: "Propuesta para el salón" } } });
  const body = { objetivo, ...tarea, contexto: "Oferta aprobada", preferencias: "Usa un tono cercano." };
  assert.deepEqual(await send("ejecutar", body), { status: 200, body: { entrega: "Propuesta para el salón" } });
  const [system, user] = calls.at(-1).data.messages;
  assert.match(system.content, /ficha del negocio/);
  assert.match(system.content, /Nunca afirmes haber accedido al CRM/);
  assert.equal(user.role, "user");
  assert.equal(JSON.parse(user.content).preferencias, body.preferencias);
  assert.equal(JSON.parse(user.content).entregasPrevias, body.contexto);
});

test("rechaza accesos externos, entradas inválidas y especialistas desconocidos antes de consultar Ollama", async () => {
  const { send, calls } = harness();
  const attempts = [
    ["plan", { objetivo }, { method: "GET" }, 405],
    ["plan", { objetivo }, { socket: { remoteAddress: "192.168.1.40" } }, 403],
    ["plan", { objetivo }, { headers: { host: "evil.test", origin: "http://evil.test" } }, 403],
    ["plan", { objetivo }, { headers: { host: "127.0.0.1:5173", origin: "http://otro.test" } }, 403],
    ["plan", { objetivo }, { headers: { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173", "content-type": "text/plain" } }, 415],
    ["plan", { objetivo: "a".repeat(4001) }, {}, 400],
    ["ejecutar", { objetivo, agente: "inventado", encargo: "algo", contexto: "" }, {}, 400],
    ["ejecutar", { objetivo, ...tarea, contexto: "", preferencias: "a".repeat(1001) }, {}, 400],
  ];
  for (const [action, input, overrides, status] of attempts) {
    assert.equal((await send(action, input, overrides)).status, status);
  }
  assert.equal(calls.length, 0);
});

test("Ollama desconectado, metadatos de modelos remotos y resultados incompletos generan errores accionables", async () => {
  const offline = harness({ tags: new Error("offline") });
  assert.equal((await offline.send("plan", { objetivo })).status, 503);
  const cloud = harness({ show: { remote_model: "remoto", details: { format: "gguf" }, capabilities: ["completion"] } });
  assert.equal((await cloud.send("plan", { objetivo })).status, 503);
  assert.deepEqual(cloud.calls.map(call => call.endpoint), ["tags", "show"]);
  const invalid = harness({ chat: { done: true, message: { content: '{"tareas":[{"agente":"otro","encargo":"x"}]}' } } });
  assert.equal((await invalid.send("plan", { objetivo })).status, 502);
  const partial = harness({ chat: { done: true, done_reason: "length", message: { content: "incompleto" } } });
  assert.equal((await partial.send("ejecutar", { objetivo, ...tarea, contexto: "" })).status, 502);
});

test("el coordinador distingue material entregable de acciones externas y propone verificaciones", async () => {
  const { send, calls } = harness();
  const objetivo = "Prepara el piloto de citas con Google Calendar para una peluquería";
  assert.equal((await send("plan", { objetivo })).status, 200);
  const [system, user] = calls.at(-1).data.messages;
  assert.match(system.content, /qué debe entregar y cómo comprobar/);
  assert.match(system.content, /El piloto de Google Calendar todavía no está conectado/);
  assert.match(system.content, /Automatizaciones define el flujo/);
  assert.match(system.content, /listado o recuento real del CRM local/);
  assert.equal(user.content, objetivo);
});

test("la Oficina carga guías de citas y calidad sin prometer una reserva ni una prueba real", async () => {
  const { send, calls } = harness({ chat: { done: true, message: { content: "Formulario y checklist del piloto" } } });
  for (const [agente, detalle] of [
    ["automatizaciones", /separa solicitud pendiente y reserva confirmada/],
    ["calidad", /Marca las pruebas como no ejecutadas/],
    ["plataforma", /no incluyas secretos ni afirmes cambios aplicados/],
    ["crm", /no inventes negocios, estados ni conteos/],
  ]) {
    assert.equal((await send("ejecutar", { objetivo, agente, encargo: "Prepara el entregable", contexto: "" })).status, 200);
    const [system] = calls.at(-1).data.messages;
    assert.match(system.content, detalle);
    assert.match(system.content, /no comprobar disponibilidad ni confirmar una cita real/);
  }
});
