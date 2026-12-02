function textoValido(value, max) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

export function leerPieza(entrega) {
  if (typeof entrega !== "string") return null;
  const fragmento = entrega.match(/\x60\x60\x60json\s*([\s\S]*?)\x60\x60\x60/i)?.[1] ?? entrega;
  try {
    const pieza = JSON.parse(fragmento);
    if (!textoValido(pieza.titulo, 90) || !Array.isArray(pieza.bloques) ||
        !pieza.bloques.length || pieza.bloques.length > 4 ||
        !pieza.bloques.every(b => textoValido(b?.titulo, 64) && textoValido(b?.texto, 150)) ||
        (pieza.llamada != null && (typeof pieza.llamada !== "string" || pieza.llamada.length > 80))) return null;
    return pieza;
  } catch {
    return null;
  }
}

function escapar(value) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export function paginaHTML(pieza) {
  const titulo = escapar(pieza.titulo);
  const bloques = pieza.bloques.map(b => `<section><h2>${escapar(b.titulo)}</h2><p>${escapar(b.texto)}</p></section>`).join("\n");
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${titulo}</title><style>
*{box-sizing:border-box}body{margin:0;color:#142d34;background:#f7f5eb;font:1.15rem/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:70rem;margin:auto;padding:clamp(2rem,7vw,7rem)}h1,h2,p{margin:0}h1{font:600 clamp(2.8rem,8vw,6.5rem)/1 Georgia,serif;letter-spacing:-.04em;margin-bottom:1em}
section{padding:1.75rem 0;border-top:1px solid #879998}h2{font-size:clamp(1.3rem,3vw,2rem);line-height:1.2;margin-bottom:.5rem}footer{margin-top:2rem;color:white;background:#164a49;padding:1.3rem 1.6rem;border-radius:.4rem}
</style></head><body><main><h1>${titulo}</h1>${bloques}${pieza.llamada ? `<footer>${escapar(pieza.llamada)}</footer>` : ""}</main></body></html>`;
}

function lineas(ctx, texto, ancho) {
  const resultado = [];
  let actual = "";
  for (const word of texto.trim().split(/\s+/)) {
    const propuesta = actual ? actual + " " + word : word;
    if (ctx.measureText(propuesta).width <= ancho) { actual = propuesta; continue; }
    if (actual) resultado.push(actual);
    actual = "";
    for (const char of word) {
      if (actual && ctx.measureText(actual + char).width > ancho) {
        resultado.push(actual);
        actual = "";
      }
      actual += char;
    }
  }
  if (actual) resultado.push(actual);
  return resultado;
}

function escribir(ctx, texto, x, y, ancho, alto, inicial, titular = false) {
  ctx.textBaseline = "top";
  for (let size = inicial; size >= 10; size--) {
    ctx.font = titular ? `bold ${size}px Georgia, serif` : `${size}px Arial, sans-serif`;
    const filas = lineas(ctx, texto, ancho);
    const paso = Math.ceil(size * 1.2);
    if (filas.length * paso > alto) continue;
    filas.forEach((f, index) => ctx.fillText(f, x, y + index * paso));
    return;
  }
}

function canvas(ancho, alto) {
  const elemento = document.createElement("canvas");
  elemento.width = ancho;
  elemento.height = alto;
  return elemento;
}

export async function cartelPNG(pieza) {
  const lienzo = canvas(1080, 1350);
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#f7f5eb";
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = "#123e42";
  ctx.fillRect(0, 0, 1080, 380);
  ctx.fillStyle = "#f7f5eb";
  escribir(ctx, pieza.titulo, 68, 64, 944, 258, 92, true);
  const alto = Math.floor((pieza.llamada ? 754 : 885) / pieza.bloques.length);
  pieza.bloques.forEach((b, i) => {
    const y = 425 + i * alto;
    ctx.fillStyle = "#81958e";
    ctx.fillRect(68, y, 944, 2);
    ctx.fillStyle = "#123e42";
    const h = Math.floor(alto * 0.4);
    escribir(ctx, b.titulo, 68, y + 15, 944, h - 12, 48, true);
    escribir(ctx, b.texto, 68, y + h + 8, 944, alto - h - 18, 35);
  });
  if (pieza.llamada) {
    ctx.fillStyle = "#d5e9be";
    ctx.fillRect(0, 1200, 1080, 150);
    ctx.fillStyle = "#123e42";
    escribir(ctx, pieza.llamada, 68, 1230, 944, 94, 44);
  }
  return new Promise((resolve, reject) => lienzo.toBlob(blob => blob ? resolve(blob) : reject(new Error("No se pudo exportar la imagen.")), "image/png"));
}

export function formatoWebM() {
  if (!globalThis.MediaRecorder || !globalThis.HTMLCanvasElement?.prototype.captureStream) return "";
  return ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(tipo => MediaRecorder.isTypeSupported(tipo)) || "";
}

export async function videoWebM(pieza, signal) {
  signal.throwIfAborted();
  const mimeType = formatoWebM();
  if (!mimeType) throw new Error("Este navegador no permite exportar vídeo WebM.");
  const lienzo = canvas(720, 1280);
  const ctx = lienzo.getContext("2d");
  const escenas = [{ titulo: pieza.titulo, texto: "" }, ...pieza.bloques];
  if (pieza.llamada) escenas.push({ titulo: pieza.llamada, texto: "" });
  function dibujar(ms) {
    const idx = Math.min(escenas.length - 1, Math.floor(ms / 3500));
    const avance = (ms % 3500) / 3500;
    const { titulo, texto } = escenas[idx];
    ctx.fillStyle = idx % 2 ? "#f7f5eb" : "#123e42";
    ctx.fillRect(0, 0, 720, 1280);
    ctx.fillStyle = idx % 2 ? "#c8dbc0" : "#23575a";
    ctx.beginPath(); ctx.arc(640 - avance * 60, 170 + avance * 55, 205, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = idx % 2 ? "#123e42" : "#f7f5eb";
    escribir(ctx, titulo, 58, 380, 604, 320, 78, true);
    if (texto) escribir(ctx, texto, 58, 730, 604, 395, 47);
  }
  dibujar(0);
  const stream = lienzo.captureStream(24);
  try {
    const grabador = new MediaRecorder(stream, { mimeType });
    const partes = [];
    return await new Promise((resolve, reject) => {
      let timer;
      const cancelar = () => { if (grabador.state !== "inactive") grabador.stop(); };
      const limpiar = () => { clearInterval(timer); signal.removeEventListener("abort", cancelar); };
      grabador.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
      grabador.onerror = () => { limpiar(); reject(new Error("Falló la grabación del vídeo.")); };
      grabador.onstop = () => {
        limpiar();
        if (signal.aborted || !partes.length) reject(new Error("La grabación no terminó."));
        else resolve(new Blob(partes, { type: mimeType }));
      };
      grabador.start();
      signal.addEventListener("abort", cancelar, { once: true });
      const inicio = performance.now();
      timer = setInterval(() => {
        const ms = performance.now() - inicio;
        if (ms >= escenas.length * 3500) cancelar();
        else dibujar(ms);
      }, 1000 / 24);
    });
  } finally { stream.getTracks().forEach(track => track.stop()); }
}
