import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { officeMiddleware } from "../local-office.js";
import { buscarFuentesPublicas } from "../local-public-search.js";
import { ejecutarEncargo, MotorNoDisponible } from "../src/components/oficina/encargos.js";
import { consultaSolicitada } from "../src/lib/oficina/consulta-publica.js";

const consulta = "gestión de citas para peluquerías";
const wikipedia = { query: { search: [{ pageid: 42, title: "Gestión de citas" }] } };
const fuentes = [{ titulo: "Gestión de citas", url: "https://es.wikipedia.org/?curid=42" }];
const signal = new AbortController().signal;

async function peticion(body, fetchImpl, overrides = {}) {
  const request = Readable.from([Buffer.from(JSON.stringify(body))]);
  Object.assign(request, {
    method: "POST", url: "/api/oficina/fuentes-publicas", socket: { remoteAddress: "127.0.0.1" },
    headers: { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173", "content-type": "application/json" },
    ...overrides,
  });
  const result = new EventEmitter();
  Object.assign(result, { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } });
  await officeMiddleware({ root: "/does-not-exist", fetchImpl, searxPort: "" })(request, result, () => assert.fail("Ruta inesperada"));
  return { status: result.statusCode, body: result.body };
}

test("busca en Wikipedia sin contactar Ollama y solo envía el tema público", async () => {
  const salida = await peticion({ consulta }, (raw, options) => {
    const url = new URL(raw);
    assert.equal(url.origin, "https://es.wikipedia.org");
    assert.equal(url.searchParams.get("srsearch"), consulta);
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    return Promise.resolve(Response.json(wikipedia));
  });
  assert.deepEqual(salida, { status: 200, body: { proveedor: "Wikipedia", fuentes, aviso: "" } });
});

test("no salen contactos, URLs, texto de proyecto, consultas de otro origen ni peticiones anónimas externas", async () => {
  const fs = () => assert.fail("No debe llamar al buscador");
  for (const body of [
    { consulta: "persona@example.com" },
    { consulta: "citas 612 345 678" },
    { consulta: "http://127.0.0.1/secret" },
    { consulta: "cómo usar mi contraseña privada" },
    { consulta, objetivo: "Cuaderno del cliente" },
  ]) assert.equal((await peticion(body, fs)).status, 400);
  assert.equal((await peticion({ consulta }, fs, { socket: { remoteAddress: "192.168.10.2" } })).status, 403);
  assert.equal((await peticion({ consulta }, fs, { headers: { host: "127.0.0.1:5173", origin: "https://otro.test" } })).status, 403);
  assert.equal(consultaSolicitada("Quiero un resumen de nuestro CRM"), "");
  assert.equal(consultaSolicitada("Objetivo privado.\nBusca en internet: " + consulta), consulta);
});

test("si se configura SearXNG, solo contacta loopback y no sigue páginas de resultados", async () => {
  const visited = [];
  const result = await buscarFuentesPublicas(consulta, { signal, searxPort: "8080", fetchImpl: async url => {
    visited.push(new URL(url).origin);
    return Response.json({ results: [
      { title: "Documento público", url: "https://example.com/doc" },
      { title: "Privado", url: "https://127.0.0.1/secret" },
      { title: "Script", url: "javascript:alert(1)" },
    ] });
  } });
  assert.deepEqual(visited, ["http://127.0.0.1:8080"]);
  assert.deepEqual(result.fuentes, [{ titulo: "Documento público", url: "https://example.com/doc" }]);
  assert.equal(result.proveedor, "SearXNG");
});

test("SearXNG sin respuesta cae a Wikipedia y hay un error claro si ninguna fuente responde", async () => {
  const visited = [];
  const res = await buscarFuentesPublicas(consulta, { signal, searxPort: "8080", fetchImpl: async url => {
    visited.push(new URL(url).origin);
    if (visited.length === 1) return new Response(null, { status: 403 });
    return Response.json(wikipedia);
  } });
  assert.equal(res.proveedor, "Wikipedia");
  assert.match(res.aviso,/No respondió/);
  assert.deepEqual(visited, ["http://127.0.0.1:8080","https://es.wikipedia.org"]);
  const fallo = await peticion({ consulta }, async () => new Response(null, { status: 503 }));
  assert.equal(fallo.status, 502);
  assert.match(fallo.body.error,/no respondió/);
});

async function correr(initial, solicitar) {
  let final;
  await ejecutarEncargo(initial, {
    solicitar, registrar: v => { final = v; }, actividad: () => {}, agentes: new Set(["legal"]),
    signal, preferencias: () => "Tono privado", memoria: "Datos del cuaderno local",
  });
  return final;
}

test("cuando falla el motor, guarda fuentes aparte y las reutiliza sin volver a buscar", async () => {
  const inicio = { objetivo: "Uso privado.\nBusca en internet: " + consulta, tareas: [], datoAdicional: "Dato privado" };
  const llamadas = [];
  const detenido = await correr(inicio, async (accion, payload) => {
    llamadas.push(accion);
    if (accion === "fuentes-publicas") {
      assert.deepEqual(payload,{consulta});
      return { proveedor:"Wikipedia", fuentes, aviso:"" };
    }
    throw new MotorNoDisponible("Ollama no responde");
  });
  assert.equal(detenido.estado,"bloqueado");
  assert.deepEqual(detenido.tareas,[]);
  assert.deepEqual(detenido.investigacion.fuentes,fuentes);
  assert.deepEqual(llamadas,["plan","fuentes-publicas"]);
  const retomar = await correr(detenido, async (accion,payload) => {
    assert.equal(accion,"plan");
    assert.match(payload.fuentesPublicas,/Wikipedia|wikipedia\.org/);
    throw new MotorNoDisponible("Ollama no responde");
  });
  assert.deepEqual(retomar.investigacion,detenido.investigacion);
});

test("sin tema autorizado no sale una búsqueda; sin avería tampoco", async () => {
  await correr({ objetivo: "Texto privado", tareas: [] }, async (accion) => {
    assert.equal(accion,"plan");
    throw new MotorNoDisponible("Ollama no responde");
  });
  const r = await correr({ objetivo: "Texto privado", consultaPublica:consulta,tareas: [] }, async accion => {
    assert.notEqual(accion,"fuentes-publicas");
    return accion === "plan" ? { tareas: [{ agente:"legal", encargo:"Preparar checklist", dependeDe:[] }] } : { entrega: "Checklist" };
  });
  assert.equal(r.estado,"completo");
});
