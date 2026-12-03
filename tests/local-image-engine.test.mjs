import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createImageEngine, ImageEngineError } from "../local-image-engine.js";

const checkpoint = "sd-xl.safetensors";
const id = "4ea1b5b4-9b43-41c5-8281-ccc93f90f7af";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRrsAAAAASUVORK5CYII=", "base64");
const texto = Buffer.from("prompt\0informacion privada");
const chunk = Buffer.alloc(texto.length + 12);
chunk.writeUInt32BE(texto.length);
chunk.write("tEXt", 4);
texto.copy(chunk, 8);
const conMeta = Buffer.concat([png.subarray(0, -12), chunk, png.subarray(-12)]);

function harness({ picture, promptId = id, stop = false, historial = false, responsePng = conMeta, modelo = checkpoint, configuracion = checkpoint } = {}) {
  const calls = [];
  let workflow, repetido = false;
  function requestImpl(options, callback) {
    const req = new EventEmitter();
    req.end = body => {
      calls.push({ ...options, body: body && JSON.parse(body) });
      queueMicrotask(() => {
        if (options.signal.aborted || stop === "connection") {
          req.emit("error", new Error("socket-local"));
          return;
        }
        let statusCode = 200, data, headers = { "content-type": "application/json" };
        if (options.path === "/models/checkpoints") data = stop === "missing" ? [] : [modelo];
        if (options.path === "/prompt") {
          workflow = JSON.parse(body).prompt;
          if (stop === "redirect") { statusCode = 307; headers.location = "https://example.test/"; }
          data = { prompt_id: promptId };
        }
        if (options.path === "/history/" + id) {
          const prefijo = workflow["9"].inputs.filename_prefix;
          data = historial || !repetido ?
            {} : { [id]: { outputs: { 9: { images: [{
              filename: prefijo + "_00001_.png", type: "output", subfolder: "", ...picture,
            }] } } } };
          repetido = true;
        }
        if (options.path.startsWith("/view?")) {
          data = responsePng;
          headers["content-type"] = "image/png";
        }
        const res = Readable.from([Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data ?? {}))]);
        Object.assign(res, { statusCode, headers, complete: true });
        callback(res);
      });
    };
    return req;
  }
  return { calls, engine: createImageEngine({ checkpoint: configuracion, requestImpl, pollMs: 1, maxWaitMs: historial ? 35 : 1000 }) };
}

test("una configuración inválida no hace peticiones", async () => {
  for (const bad of ["../sdxl.safetensors", "https://example.test/sd-xl.safetensors", "modelo.ckpt"]) {
    const engine = createImageEngine({ checkpoint: bad, requestImpl: () => assert.fail("No debe abrir una conexión.") });
    assert.equal((await engine.status()).disponible, false);
    await assert.rejects(engine.generate({ prompt: "salón" }), { statusCode: 503 });
  }
});
test("estado diferencia ComfyUI apagado y modelo no instalado", async () => {
  for (const [stop, msg] of [["connection", /conectar/], ["missing", /no encuentra el modelo/]]) {
    const { engine, calls } = harness({ stop });
    const status = await engine.status();
    assert.equal(status.disponible, false);
    assert.match(status.mensaje, msg);
    assert.deepEqual(calls.map(c => c.path), ["/models/checkpoints"]);
  }
});
test("genera una portada en loopback con nodos fijos y quita los metadatos", async () => {
  const { engine, calls } = harness();
  assert.equal((await engine.status()).disponible, true);
  assert.deepEqual(await engine.generate({ prompt: "Peluquería: embedding:local" }), png);
  assert.ok(calls.every(c => c.hostname === "127.0.0.1" && c.port === 8188 && c.agent === false));
  const graph = calls.find(c => c.path === "/prompt").body.prompt;
  assert.equal(Object.keys(graph).length, 7);
  assert.equal(graph["4"].inputs.ckpt_name, checkpoint);
  assert.equal(graph["5"].inputs.width, 1024);
  assert.equal(graph["5"].inputs.batch_size, 1);
  assert.match(graph["6"].inputs.text, /Peluquería/);
  assert.doesNotMatch(graph["6"].inputs.text, /embedding:/i);
  const output = new URL(calls.at(-1).path, "http://127.0.0.1:8188");
  assert.equal(output.searchParams.get("filename"), graph["9"].inputs.filename_prefix + "_00001_.png");
  assert.equal(output.searchParams.get("subfolder"), "");
  assert.equal(output.searchParams.get("type"), "output");
});
test("rechaza datos extraños y no sigue redirecciones ni descarga otras rutas", async () => {
  for (const opts of [{ stop: "redirect" }, { promptId: "../queue" }, { picture: { subfolder: "../otro" } },
    { picture: { filename: "nombre-sin-prefijo.png" } }, { picture: { type: "input" } }]) {
    const { engine, calls } = harness(opts);
    await assert.rejects(engine.generate({ prompt: "Cafetería", formato: "galeria" }), ImageEngineError);
    assert.ok(calls.every(c => !c.path.startsWith("/view") && !c.path.includes("..")));
  }
});
test("limita el tamaño y la validez de la imagen y del encargo", async () => {
  for (const buffer of [Buffer.alloc(8 * 1024 * 1024 + 1), Buffer.from("no es un png")]) {
    const { engine, calls } = harness({ responsePng: buffer });
    await assert.rejects(engine.generate({ prompt: "Panadería" }), /demasiado grande|PNG válida/);
    const count = calls.length;
    await assert.rejects(engine.generate({ prompt: "x".repeat(2001) }), { statusCode: 400 });
    assert.equal(calls.length, count);
  }
});
test("una sola generación en curso; abortar la espera no cancela la cola general", async () => {
  const { engine, calls } = harness({ historial: true });
  const control = new AbortController();
  const work = engine.generate({ prompt: "Salón", signal: control.signal });
  while (!calls.some(c => c.path.startsWith("/history/"))) await new Promise(resolve => setTimeout(resolve, 1));
  await assert.rejects(engine.generate({ prompt: "Segundo" }), { statusCode: 409 });
  control.abort();
  await assert.rejects(work, { statusCode: 499 });
  await assert.rejects(engine.generate({ prompt: "Tercero" }), { statusCode: 409 });
  await new Promise(resolve => setTimeout(resolve, 55));
  assert.equal(calls.filter(c => c.path === "/prompt").length, 1);
  assert.ok(calls.every(c => ["/models/checkpoints", "/prompt", "/history/" + id].includes(c.path)));
});
test("espera limitada si el motor no acaba", async () => {
  const { engine } = harness({ historial: true });
  await assert.rejects(engine.generate({ prompt: "Portada" }), { statusCode: 504 });
});

test("reconoce el modelo SDXL estándar sin variable de entorno", async () => {
  const modelo = "sd_xl_base_1.0.safetensors";
  const { engine, calls } = harness({ modelo, configuracion: "" });
  assert.equal((await engine.status()).disponible, true);
  assert.deepEqual(await engine.generate({ prompt: "salón" }), png);
  const enviado = calls.find(c => c.path === "/prompt").body.prompt;
  assert.equal(enviado["4"].inputs.ckpt_name, modelo);
  const sinModelo = harness({ modelo, configuracion: "", stop: "missing" });
  assert.match((await sinModelo.engine.status()).mensaje, /sd_xl_base_1\.0\.safetensors/);
});


test("el flujo coloca el sector primero y aplica las exclusiones en el campo negativo", async () => {
  const { engine, calls } = harness();
  await engine.generate({ prompt: "Hair salon interior with styling chairs", evitar: "kitchen, ovens" });
  const graph = calls.find(c => c.path === "/prompt").body.prompt;
  assert.match(graph["6"].inputs.text, /^Hair salon interior/);
  assert.match(graph["7"].inputs.text, /^kitchen, ovens, readable text/);
});
