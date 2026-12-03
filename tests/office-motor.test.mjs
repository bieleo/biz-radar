import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { fileURLToPath, URL } from "node:url";
import { Buffer } from "node:buffer";
import test from "node:test";
import { officeMiddleware } from "../local-office.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const tarea = { agente: "comercial", encargo: "Redacta una propuesta de captación." };
const entregaCompleta = entrega => JSON.stringify({ entrega, problema: "", siguientePaso: "" });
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
  const { send, calls } = harness({ chat: { done: true, message: { content: entregaCompleta("Propuesta para el salón") } } });
  const body = { objetivo, ...tarea, contexto: "Oferta aprobada", preferencias: "Usa un tono cercano." };
  assert.deepEqual(await send("ejecutar", body), { status: 200, body: { entrega: "Propuesta para el salón" } });
  const [system, user] = calls.at(-1).data.messages;
  assert.match(system.content, /ficha del negocio/);
  assert.match(system.content, /Nunca afirmes que has consultado CRM/);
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

test("el editor llama al agente Webs con la página actual sin enviar el destino del botón", async () => {
  const tema = { titulo: "Salón", intro: "Nueva presentación", boton: "Pedir cita", tema: "claro", secciones: [] };
  const { send, calls } = harness({ chat: { done: true, message: { content: JSON.stringify(tema) } } });
  const result = await send("editor-web", { objetivo: "Mejora la presentación", base: { ...tema, intro: "Anterior", enlace: "https://example.com/citas" } });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.pagina, { ...tema, enlace: "", disenio: "editorial", visual: { portada: null, galeria: [] } });
  const chat = calls.at(-1).data;
  assert.ok(chat.format.properties.secciones);
  assert.match(chat.messages[0].content, /aplica solo los cambios pedidos/);
  const contenido = JSON.parse(chat.messages[1].content);
  assert.equal(contenido.paginaActual.intro, "Anterior");
  assert.equal(Object.hasOwn(contenido.paginaActual, "enlace"), false);
});

test("el editor rechaza propuestas mal formadas sin devolver una página", async () => {
  const { send, calls } = harness({ chat: { done: true, message: { content: "{}" } } });
  assert.equal((await send("editor-web", { objetivo, base: {} })).status, 400);
  assert.deepEqual(calls, []);
  const result = await send("editor-web", { objetivo, base: null });
  assert.equal(result.status, 502);
  assert.match(result.body.error, /borrador no ha cambiado/);
  assert.equal(Object.hasOwn(result.body, "pagina"), false);
});

test("la bandeja solicita solo un borrador para casos ficticios del catálogo", async () => {
  const { send, calls } = harness({ chat: { done: true, message: { content: JSON.stringify({ respuesta: "Revisamos la franja antes de confirmar." }) } } });
  assert.equal((await send("atencion-demo", { objetivo: "texto de un cliente real" })).status, 400);
  assert.deepEqual(calls, []);
  const r = await send("atencion-demo", { objetivo: "cita", mensaje: "No se usa este texto" });
  assert.deepEqual(r.body, { respuesta: "Revisamos la franja antes de confirmar." });
  const [system, user] = calls.at(-1).data.messages;
  assert.match(system.content, /No confirmes citas/);
  assert.match(user.content, /día de la demo/);
  assert.doesNotMatch(user.content, /No se usa/);
});

test("la bandeja rechaza borradores vacíos o no estructurados", async () => {
  const { send } = harness({ chat: { done: true, message: { content: "enviado" } } });
  const result = await send("atencion-demo", { objetivo: "precio" });
  assert.equal(result.status, 502);
  assert.equal(Object.hasOwn(result.body, "respuesta"), false);
});

test("el coordinador y especialistas reciben memoria aprobada solo en el encargo correspondiente", async () => {
  const memoria = '{"cuaderno":"Salón A","notas":[{"texto":"El cierre de caja es a las 19:00."}]}';
  const p = harness();
  assert.equal((await p.send("plan",{objetivo,memoria})).status,200);
  assert.equal(JSON.parse(p.calls.at(-1).data.messages[1].content).memoriaAprobada,memoria);
  const c = harness({ chat:{done:true,message:{content:entregaCompleta("Una propuesta")}} });
  assert.equal((await c.send("ejecutar",{objetivo,...tarea,contexto:"Trabajo previo",memoria})).status,200);
  const [sys,usr] = c.calls.at(-1).data.messages;
  assert.match(sys.content,/notas aprobadas como referencia/);
  assert.equal(JSON.parse(usr.content).entregasPrevias,"Trabajo previo");
  assert.equal(JSON.parse(usr.content).memoriaAprobada,memoria);
  assert.equal((await c.send("plan",{objetivo,memoria:"x".repeat(3501)})).status,400);
});

test("el motor valida las dependencias y distingue el trabajo parcial de una entrega", async () => {
  const independiente = { ...tarea, dependeDe: [] };
  const espera = { agente: "legal", encargo: "Revisar el borrador", dependeDe: [1] };
  const p = harness({ chat: { done: true, message: { content: JSON.stringify({ tareas: [independiente, espera] }) } } });
  assert.deepEqual((await p.send("plan",{objetivo})).body.tareas,[independiente, espera]);
  const invalido = harness({ chat: { done: true, message: { content: JSON.stringify({ tareas: [{ ...independiente, dependeDe: [1] }] }) } } });
  assert.equal((await invalido.send("plan",{objetivo})).status,502);
  const parcial = { entrega: "Borrador comercial listo", problema: "Falta el precio aprobado.", siguientePaso: "Confirma el precio del servicio." };
  const a = harness({ chat: { done: true, message: { content: JSON.stringify(parcial) } } });
  assert.deepEqual((await a.send("ejecutar",{objetivo,...tarea,contexto:""})).body,parcial);
});

test("Comercial puede ejecutar su calculadora, sin inventar cifras ni llamar herramientas de otro agente", async () => {
  const salida = { entrega: "", problema: "", siguientePaso: "", calculo: { alta: 120, mensual: 50, meses: 3 } };
  const encargo = { ...tarea, contexto: "", objetivo: "Calcula: alta 120 €, mensual 50 € durante 3 meses." };
  const m = harness({ chat: { done: true, message: { content: JSON.stringify(salida) } } });
  assert.match((await m.send("ejecutar", encargo)).body.entrega, /Total de 3 meses: 270 €/);
  const falta = await m.send("ejecutar", { ...encargo, objetivo: "Instalación 120 € y mensualidad de 50 €." });
  assert.match(falta.body.problema,/cifras explícitas/);
  assert.equal(falta.body.entrega,"");
  assert.equal((await m.send("ejecutar", { ...encargo, agente: "legal" })).status,502);
});
