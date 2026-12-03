import test from "node:test";
import assert from "node:assert/strict";
import { aplicarImagenesWeb, prepararImagenesWeb, quiereImagenesWeb } from "../src/lib/oficina/imagenes-web.js";
import { ejecutarEncargo } from "../src/components/oficina/encargos.js";

const portada = { id: "salon", alt: "Foto de prueba" };
const objetivo = "Crea una web para una peluquería y sus servicios";
const agentes = new Set(["webs","imagenes"]);

test("solo crea imágenes automáticas para webs nuevas y permite excluirlas", () => {
  assert.ok(quiereImagenesWeb(objetivo));
  assert.ok(!quiereImagenesWeb(objetivo + " sin fotos"));
  assert.ok(!quiereImagenesWeb("Modifica la web de mi negocio"));
  assert.ok(!quiereImagenesWeb("Prepara una campaña en redes"));
});
test("el lote conserva la portada si falla la galería y no genera con el motor apagado", async () => {
  const calls = [];
  const outcome = await prepararImagenesWeb(objetivo, undefined, {
    buscar: async () => null, estado: async () => ({ disponible: true }), generar: async ({ formato }) => {
      calls.push(formato);
      if (formato === "portada") return portada;
      throw new Error("Falló la galería");
    },
  });
  assert.deepEqual(calls, ["portada","galeria"]);
  assert.deepEqual(outcome, { visual: { portada, galeria: [] }, aviso: "Falló la galería" });
  assert.equal(aplicarImagenesWeb(undefined, outcome).portada, portada);
  const offline = await prepararImagenesWeb(objetivo, undefined, {
    buscar: async () => null, estado: async () => ({ disponible: false, mensaje: "Arranca ComfyUI" }), generar: async () => assert.fail(),
  });
  assert.equal(offline.aviso, "Arranca ComfyUI");
});
test("la oficina prepara y guarda las imágenes antes de Webs, sin pasarlas a Ollama", async () => {
  const calls = [];
  let ultimo;
  const opts = {
    agentes, signal: new AbortController().signal,
    prepararImagenes: async () => { calls.push("imagenes"); return { visual: { portada, galeria: [] } }; },
    solicitar: async (accion, payload) => {
      assert.ok(!JSON.stringify(payload).includes("Foto de prueba"));
      calls.push(accion);
      return accion === "plan" ? { tareas: [{ agente:"webs", encargo:"Crea la web", dependeDe:[] }] } : { entrega:"Web terminada" };
    },
    registrar: async actual => { ultimo = actual; }, actividad: () => {}, preferencias: () => "",
  };
  await ejecutarEncargo({ id:"demo", objetivo, tareas:[] }, opts);
  assert.deepEqual(calls, ["imagenes","plan","ejecutar"]);
  assert.equal(ultimo.estado,"completo");
  assert.deepEqual(ultimo.imagenesWeb.visual.portada, portada);
});

test("el acceso al generador se valida antes de enviar el encargo al motor local", async () => {
  const { officeMiddleware } = await import("../local-office.js");
  const { Readable } = await import("node:stream");
  const { EventEmitter } = await import("node:events");
  const expected = Buffer.from([137,80,78,71]);
  const calls = [];
  const middleware = officeMiddleware({ root: "/unused", imageEngine: {
    status: async () => ({ disponible: true, mensaje: "Listo" }),
    generate: async ({ prompt, formato }) => { calls.push({ prompt, formato }); return expected; },
  } });
  function send({ method = "POST", origin = "http://127.0.0.1:5173", body = {} } = {}) {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
      url: "/api/oficina/imagenes-web", method, headers: { origin, host: "127.0.0.1:5173", "content-type":"application/json" },
      socket: { remoteAddress: "127.0.0.1" },
    });
    const headers = {};
    return new Promise((resolve, reject) => {
      const res = Object.assign(new EventEmitter(), { destroyed: false, statusCode: 200,
        setHeader: (k,v) => { headers[k] = v; },
        end: b => resolve({ status: res.statusCode, body: b, headers }),
      });
      middleware(req, res, () => reject(new Error("Ruta no registrada"))).catch(reject);
    });
  }
  assert.equal((await send({ origin: "https://otra-web.test" })).status,403);
  assert.equal((await send({ body: { descripcion:"Peluquería", formato:"otro" } })).status,400);
  assert.equal(JSON.parse((await send({ method: "GET" })).body).disponible,true);
  assert.equal(calls.length,0);
  const generado = await send({ body:{ descripcion:"Peluquería",formato:"portada" } });
  assert.equal(generado.status,200);
  assert.equal(generado.headers["Content-Type"],"image/png");
  assert.deepEqual(generado.body,expected);
  assert.match(calls[0].prompt,/^Hair salon interior/);
});


