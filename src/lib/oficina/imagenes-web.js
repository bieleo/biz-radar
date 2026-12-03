import { fotoDesdeArchivo, visualVacio } from "./web-media.js";

const endpoint = "/api/oficina/imagenes-web";
const textoSimple = s => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export function quiereImagenesWeb(objetivo, { editor = false } = {}) {
  const t = textoSimple(objetivo);
  if (!t.trim() || /\b(?:sin (?:fotos|imagenes)|no (?:uses|pongas|incluyas|generes) (?:fotos|imagenes)|(?:usa|utiliza) (?:solo )?(?:mis |nuestras )?fotos (?:reales|propias))\b/.test(t)) return false;
  if (editor) return true;
  return /\b(?:web|website|pagina|landing)\b/.test(t) &&
    /\b(?:crea(?:me|r)?|haz(?:me)?|hacer|mont(?:a|ar)|disena(?:me|r)?|genera(?:me|r)?|prepara(?:me|r)?|quiero|necesito)\b/.test(t) &&
    !/\b(?:(?:revisa|modifica|actualiza|publica|copia|clona)(?:r)?|no quiero (?:una )?web)\b/.test(t);
}

export async function estadoImagenes(signal) {
  const res = await fetch(endpoint, { method: "GET", signal, cache: "no-store" });
  if (!res.ok) throw new Error("No se pudo comprobar el motor local de imágenes.");
  const estado = await res.json();
  if (typeof estado.disponible !== "boolean" || typeof estado.mensaje !== "string") {
    throw new Error("No se pudo comprobar el motor local de imágenes.");
  }
  return estado;
}
export async function generarImagenWeb({ descripcion, formato }, signal) {
  const res = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ descripcion: descripcion.trim().slice(0, 900), formato }), signal,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || "No se pudo generar la imagen en este PC.");
  }
  if (res.headers.get("content-type")?.split(";")[0] !== "image/png") throw new Error("El motor no devolvió una imagen válida.");
  const foto = await fotoDesdeArchivo(await res.blob());
  return { ...foto, generada: true, alt: formato === "portada" ? "Imagen ilustrativa de portada" : "Imagen ilustrativa de un servicio" };
}

export async function prepararImagenesWeb(objetivo, signal, dependencias = {}) {
  const estado = dependencias.estado ?? estadoImagenes;
  const generar = dependencias.generar ?? generarImagenWeb;
  const visual = visualVacio();
  let aviso = "";
  try {
    const motor = await estado(signal);
    if (!motor.disponible) return { visual, aviso: motor.mensaje };
    const t = textoSimple(objetivo);
    const formatos = /\b(?:sin galeria|solo (?:la )?portada)\b/.test(t) ? ["portada"] : ["portada", "galeria"];
    for (const formato of formatos) {
      signal?.throwIfAborted();
      try {
        const foto = await generar({ descripcion: objetivo, formato }, signal);
        if (formato === "portada") visual.portada = foto;
        else visual.galeria.push(foto);
      } catch (e) {
        signal?.throwIfAborted();
        aviso = e.message || "No se pudo completar el lote de imágenes.";
        break;
      }
    }
  } catch (e) {
    signal?.throwIfAborted();
    aviso = e.message || "El motor de imágenes no está disponible.";
  }
  return { visual, aviso };
}

export function describirVisualWeb(resultado) {
  const n = Number(Boolean(resultado?.visual?.portada)) + (resultado?.visual?.galeria?.length ?? 0);
  if (n) return `Imágenes preparó ${n} ${n === 1 ? "imagen ilustrativa" : "imágenes ilustrativas"} para Webs.` + (resultado.aviso ? " " + resultado.aviso : "");
  return resultado?.aviso ? "Imágenes no pudo generar fotos. Webs continúa con las opciones locales. " + resultado.aviso : "";
}

export function aplicarImagenesWeb(base = visualVacio(), resultado) {
  const visual = resultado?.visual;
  if (!visual) return base;
  return { portada: visual.portada ?? base.portada, galeria: visual.galeria.length ? visual.galeria : base.galeria };
}
