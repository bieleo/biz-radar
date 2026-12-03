import { randomBytes, randomInt } from "node:crypto";
import { request } from "node:http";
import { setTimeout as pausa } from "node:timers/promises";

export class ImageEngineError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "ImageEngineError";
    this.statusCode = statusCode;
  }
}
const host = "127.0.0.1";
const port = 8188;
const maxJson = 1024 * 1024;
const maxPng = 8 * 1024 * 1024;
const pngSig = Buffer.from([137,80,78,71,13,10,26,10]);
const maxPrompt = 2000;
const checkpointPredeterminado = "sd_xl_base_1.0.safetensors";
const modelPattern = /^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,125}\.safetensors$/iu;
const jobPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

const mal = (message, code) => new ImageEngineError(message, code);
const abortado = () => mal("Se canceló la espera de la imagen.", 499);
const noConfig = () => mal("Configura BIZ_RADAR_IMAGE_CHECKPOINT con el nombre de un modelo .safetensors compatible con SDXL.", 503);
const noComfy = () => mal("No se pudo conectar a ComfyUI local. Comprueba que esté abierto en 127.0.0.1:8188.", 503);

// Raw, direct loopback HTTP: no DNS, no inherited proxy, no redirects and no caller-supplied host.
function intercambio({ path, payload, cap, signal, requestImpl }) {
  return new Promise((resolve, reject) => {
    const method = payload ? "POST" : "GET";
    const body = payload ? Buffer.from(JSON.stringify(payload)) : null;
    const timeout = AbortSignal.timeout(path === "/view" || path.startsWith("/view?") ? 10000 : 4500);
    const req = requestImpl({
      hostname: host, port, path, method, agent: false, signal: AbortSignal.any([signal, timeout]),
      headers: body ? { "content-type": "application/json", "content-length": body.length } : {},
    }, res => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.destroy();
        reject(mal(path === "/prompt" ? "ComfyUI rechazó el flujo de imagen. Revisa el modelo SDXL y la consola de ComfyUI." :
          "ComfyUI no respondió como se esperaba.", 502));
        return;
      }
      const blocks = [];
      let bytes = 0;
      if (Number(res.headers["content-length"]) > cap) {
        res.destroy();
        reject(mal("ComfyUI devolvió un resultado demasiado grande."));
        return;
      }
      res.on("data", chunk => {
        bytes += chunk.length;
        if (bytes > cap) {
          res.destroy();
          reject(mal("ComfyUI devolvió un resultado demasiado grande."));
        } else blocks.push(chunk);
      });
      res.on("end", () => resolve({ bytes: Buffer.concat(blocks, bytes), contentType: res.headers["content-type"] }));
      res.on("error", () => reject(signal.aborted ? abortado() : noComfy()));
      res.on("close", () => { if (!res.complete) reject(signal.aborted ? abortado() : noComfy()); });
    });
    req.on("error", () => reject(signal.aborted ? abortado() : noComfy()));
    req.end(body);
  });
}

function flujo(checkpoint, prompt, evitar, formato, prefijo) {
  const portada = formato === "portada";
  return {
    3: { class_type: "KSampler", inputs: { model: ["4", 0], positive: ["6", 0], negative: ["7", 0],
      latent_image: ["5", 0], seed: randomInt(2 ** 47), steps: 24, cfg: 6, sampler_name: "euler", scheduler: "normal", denoise: 1 } },
    4: { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: checkpoint } },
    5: { class_type: "EmptyLatentImage", inputs: { width: portada ? 1024 : 832, height: portada ? 640 : 832, batch_size: 1 } },
    6: { class_type: "CLIPTextEncode", inputs: { clip: ["4", 1],
      text: prompt } },
    7: { class_type: "CLIPTextEncode", inputs: { clip: ["4", 1],
      text: (evitar ? evitar + ", " : "") + "readable text, typography, watermarks, logos, distorted hands, low resolution, advertising claims, collage" } },
    8: { class_type: "VAEDecode", inputs: { samples: ["3", 0], vae: ["4", 2] } },
    9: { class_type: "SaveImage", inputs: { images: ["8", 0], filename_prefix: prefijo } },
  };
}

function pngSinMetadatos(bytes) {
  const fail = () => mal("ComfyUI no devolvió una imagen PNG válida.");
  if (bytes.length < 45 || !bytes.subarray(0, 8).equals(pngSig)) throw fail();
  let i = 8, idat = false;
  const output = [pngSig];
  while (i + 12 <= bytes.length) {
    const count = bytes.readUInt32BE(i);
    const end = i + count + 12;
    if (end > bytes.length) throw fail();
    const type = bytes.toString("latin1", i + 4, i + 8);
    if (i === 8) {
      if (type !== "IHDR" || count !== 13) throw fail();
      const width = bytes.readUInt32BE(i + 8), height = bytes.readUInt32BE(i + 12);
      if (width < 1 || height < 1 || width > 1024 || height > 1024) throw fail();
    } else if (type === "IHDR") throw fail();
    if (type === "IDAT" && count > 0) idat = true;
    if (["IHDR", "PLTE", "IDAT", "IEND", "tRNS"].includes(type)) output.push(bytes.subarray(i, end));
    if (type === "IEND") {
      if (!idat || count !== 0 || end !== bytes.length) throw fail();
      return Buffer.concat(output);
    }
    i = end;
  }
  throw fail();
}

function escuchar(task, signal) {
  if (!signal) return task;
  return new Promise((resolve, reject) => {
    const abort = () => reject(abortado());
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    task.then(
      result => { signal.removeEventListener("abort", abort); resolve(result); },
      error => { signal.removeEventListener("abort", abort); reject(error); },
    );
  });
}

export function createImageEngine({ checkpoint = "", requestImpl = request, maxWaitMs = 150_000, pollMs = 1250 } = {}) {
  const solicitado = typeof checkpoint === "string" ? checkpoint.trim() || checkpointPredeterminado : "";
  const config = modelPattern.test(solicitado) ? solicitado : "";
  let ocupado = false;
  let pausaHasta = 0;
  async function json(path, signal, payload) {
    const { bytes } = await intercambio({ path, signal, payload, requestImpl, cap: maxJson });
    try { return JSON.parse(bytes.toString("utf8")); }
    catch { throw mal("ComfyUI no devolvió una respuesta válida."); }
  }
  async function comprobar(signal) {
    if (!config) throw noConfig();
    const modelos = await json("/models/checkpoints", signal);
    if (!Array.isArray(modelos)) throw mal("No pude comprobar los modelos instalados en ComfyUI.");
    if (!modelos.includes(config)) throw mal("ComfyUI está abierto, pero no encuentra el modelo «" + config + "». Pon ese archivo en ComfyUI/models/checkpoints y reinicia ComfyUI.", 503);
  }
  return {
    async status({ signal = new AbortController().signal } = {}) {
      try {
        await comprobar(signal);
        return { disponible: true, mensaje: ocupado ? "ComfyUI local está generando otra imagen." : "ComfyUI local y el modelo están disponibles." };
      } catch (e) {
        return { disponible: false, mensaje: e instanceof ImageEngineError ? e.message : noComfy().message };
      }
    },
    async generate({ prompt, evitar = "", formato = "portada", signal } = {}) {
      if (signal?.aborted) throw abortado();
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > maxPrompt ||
          typeof evitar !== "string" || evitar.length > 300 || (formato !== "portada" && formato !== "galeria")) {
        throw mal("Describe la imagen con hasta 2000 caracteres y elige portada o galería.", 400);
      }
      if (ocupado || Date.now() < pausaHasta) throw mal("Ya hay una generación local en curso. Espera un momento antes de volver a intentarlo.", 409);
      ocupado = true;
      const task = (async () => {
        const deadline = AbortSignal.timeout(maxWaitMs);
        const prefijo = "BizRadar_" + randomBytes(12).toString("hex");
        try {
          await comprobar(deadline);
          if (signal?.aborted) throw abortado();
          const queued = await json("/prompt", deadline, { prompt: flujo(config, prompt.trim().replace(/embedding\s*:/giu, "embedding "), evitar.replace(/embedding\s*:/giu, "embedding "), formato, prefijo) });
          if (typeof queued?.prompt_id !== "string" || !jobPattern.test(queued.prompt_id)) {
            throw mal("ComfyUI no confirmó que recibiera el encargo de imagen.");
          }
          while (!deadline.aborted) {
            const history = await json("/history/" + queued.prompt_id, deadline);
            const item = history?.[queued.prompt_id];
            if (item) {
              if (item.status?.status_str === "error") throw mal("ComfyUI no pudo generar la imagen. Revisa su consola y el modelo.");
              const pic = item.outputs?.["9"]?.images?.[0];
              if (pic && pic.type === "output" && pic.subfolder === "" &&
                  typeof pic.filename === "string" && pic.filename.startsWith(prefijo) &&
                  /^_\d{5,12}_\.png$/.test(pic.filename.slice(prefijo.length))) {
                const q = new URLSearchParams({ filename: pic.filename, type: "output", subfolder: "" });
                const out = await intercambio({ path: "/view?" + q, signal: deadline, requestImpl, cap: maxPng });
                if (!/^image\/png(?:;|$)/i.test(out.contentType ?? "")) throw mal("ComfyUI no devolvió una imagen PNG.");
                return pngSinMetadatos(out.bytes);
              }
              throw mal("ComfyUI terminó, pero no devolvió una imagen para este encargo.");
            }
            await pausa(pollMs, null, { signal: deadline });
          }
          throw abortado();
        } catch (e) {
          if (deadline.aborted) {
            pausaHasta = Date.now() + 20_000;
            throw mal("ComfyUI tardó demasiado. Puede seguir trabajando: mira su cola antes de repetir.", 504);
          }
          throw e instanceof ImageEngineError ? e : noComfy();
        } finally { ocupado = false; }
      })();
      // Closing the editor cancels the caller's wait, not other users' ComfyUI jobs.
      return escuchar(task, signal);
    },
  };
}

