import { creditosFoto } from "./fotos-fuentes.js";
import { fotosSalon } from "./web-fotos-salon.js";

export const maxFotos = 3;
export const maxImagen = 72000;
export const disenios = { editorial: "Editorial · imagen al lado", escaparate: "Escaparate · portada panorámica" };
const alternativas = {
  salon: "Interior de un salón con espejos y luz cálida",
  corte: "Profesional cortando el pelo en un salón",
  color: "Detalle de cabello con reflejos cálidos",
  manicura: "Detalle de una manicura en tonos naturales",
};
export const visualVacio = () => ({ portada: null, galeria: [] });
export function visualSalon({ manicura = false, sinGaleria = false } = {}) {
  const foto = id => ({ id, alt: alternativas[id] });
  return { portada: foto("salon"), galeria: sinGaleria ? [] : ["corte", "color", ...(manicura ? ["manicura"] : [])].map(foto) };
}
export function visualDelEncargo(texto) {
  const normalized = String(texto ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  if (/\b(?:sin (?:fotos|imagenes)|no (?:uses|pongas|incluyas|generes) (?:fotos|imagenes)|(?:usa|utiliza) (?:solo )?(?:mis |nuestras )?fotos (?:reales|propias))\b/.test(normalized)) return visualVacio();
  return /\b(?:peluquerias?|salon de belleza|salon capilar)\b/.test(normalized)
    ? visualSalon({ manicura: /\b(?:manicura|pedicura)\b/.test(normalized), sinGaleria: /\bsin galeria\b/.test(normalized) })
    : visualVacio();
}
export function validarFoto(foto) {
  if (!foto || typeof foto.alt !== "string" || foto.alt.length > 140) throw new Error("La descripción de la imagen no es válida.");
  if (typeof foto.id === "string" && Object.hasOwn(alternativas, foto.id)) return { id: foto.id, alt: foto.alt };
  if (typeof foto.datos !== "string" || foto.datos.length > maxImagen ||
      !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(foto.datos)) {
    throw new Error("La imagen no es válida o supera el tamaño permitido.");
  }
  const credito = foto.credito == null ? null : creditosFoto(foto.credito);
  if (foto.credito != null && !credito) throw new Error("No se pudo verificar el crédito de la foto pública.");
  return { datos: foto.datos, alt: foto.alt, ...(credito && { credito }), ...(foto.generada === true && !credito && { generada: true }) };
}
export function validarVisual(visual = visualVacio()) {
  if (!visual || !Array.isArray(visual.galeria) || visual.galeria.length > maxFotos) throw new Error("La galería no es válida.");
  return { portada: visual.portada == null ? null : validarFoto(visual.portada), galeria: visual.galeria.map(validarFoto) };
}
export function fuenteFoto({ id, datos }) {
  return id ? "data:image/webp;base64," + fotosSalon[id] : datos;
}
export async function fotoDesdeArchivo(archivo) {
  if (!archivo || archivo.size > 12 * 1024 * 1024 || !/^image\/(?:jpeg|png|webp)$/.test(archivo.type)) {
    throw new Error("Elige una foto JPG, PNG o WebP de hasta 12 MB.");
  }
  const bitmap = await createImageBitmap(archivo);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx || !bitmap.width || !bitmap.height) throw new Error("No se pudo leer la foto.");
    for (const [dimension, calidad] of [[1200, .8], [1000, .73], [820, .65], [620, .57], [420, .48], [320, .4]]) {
      const escala = Math.min(1, dimension / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const datos = canvas.toDataURL("image/webp", calidad);
      if (datos.length <= maxImagen && datos.startsWith("data:image/webp;base64,UklGR")) return { datos, alt: "" };
    }
    throw new Error("No pude reducir esta foto. Prueba con otra.");
  } finally { bitmap.close(); }
}


