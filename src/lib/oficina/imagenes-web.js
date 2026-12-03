import { creditosFoto, sectorFotos, temaFotoSolicitado } from "./fotos-fuentes.js";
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

export async function buscarImagenWeb({ sector, formato, tema, excluir }, signal) {
  const res = await fetch("/api/oficina/fotos-publicas", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ sector, formato, tema, excluir }),
  });
  if (!res.ok) throw new Error("No se pudo consultar Wikimedia Commons.");
  const { foto } = await res.json();
  if (!foto) return null;
  const credito = creditosFoto(foto.credito);
  if (!credito || !["image/jpeg","image/png","image/webp"].includes(foto.mime) ||
      typeof foto.datos !== "string" || foto.datos.length > 2796204) {
    throw new Error("La foto pública no trae una licencia válida.");
  }
  const bytes = Uint8Array.from(atob(foto.datos), c => c.charCodeAt(0));
  const imagen = await fotoDesdeArchivo(new Blob([bytes], { type: foto.mime }));
  return { ...imagen, alt: credito.titulo.slice(0, 140), credito };
}

export async function prepararImagenesWeb(objetivo, signal, dependencias = {}) {
  const estado = dependencias.estado ?? estadoImagenes;
  const generar = dependencias.generar ?? generarImagenWeb;
  const buscar = dependencias.buscar ?? buscarImagenWeb;
  const visual = visualVacio();
  const avisos = new Set();
  const t = textoSimple(objetivo);
  const noBuscar = /\b(?:sin (?:buscar|internet)|genera (?:todas las|todas mis) (?:imagenes|fotos)|solo (?:imagenes|fotos) generadas)\b/.test(t);
  const sector = noBuscar ? "" : sectorFotos(objetivo);
  const tema = noBuscar ? "" : temaFotoSolicitado(objetivo);
  const formatos = /\b(?:sin galeria|solo (?:la )?portada)\b/.test(t) ? ["portada"] : ["portada", "galeria"];
  const porFormato = new Map();
  let excluir = "";
  if (sector || tema) {
    for (const formato of formatos) {
      signal?.throwIfAborted();
      try {
        const foto = await buscar({ sector, formato, tema, excluir }, signal);
        if (foto?.credito?.fuente && foto.credito.fuente !== excluir) {
          porFormato.set(formato, foto);
          excluir = foto.credito.fuente;
        }
      } catch {
        signal?.throwIfAborted();
        avisos.add("No se pudo consultar Wikimedia Commons.");
      }
    }
  }
  const pendientes = formatos.filter(f => !porFormato.has(f));
  if (pendientes.length) {
    try {
      const motor = await estado(signal);
      if (!motor.disponible) avisos.add(motor.mensaje);
      else {
        for (const formato of pendientes) {
          signal?.throwIfAborted();
          try {
            const foto = await generar({ descripcion: objetivo, formato }, signal);
            if (foto) porFormato.set(formato, foto);
          } catch (e) {
            signal?.throwIfAborted();
            avisos.add(e.message || "No se pudo completar el lote de imágenes.");
            break;
          }
        }
      }
    } catch (e) {
      signal?.throwIfAborted();
      avisos.add(e.message || "El motor de imágenes no está disponible.");
    }
  }
  visual.portada = porFormato.get("portada") ?? null;
  if (porFormato.has("galeria")) visual.galeria.push(porFormato.get("galeria"));
  return { visual, aviso: [...avisos].filter(Boolean).join(" ") };
}

export function describirVisualWeb(resultado) {
  const fotos = [resultado?.visual?.portada, ...(resultado?.visual?.galeria ?? [])].filter(Boolean);
  if (fotos.length) {
    const publicas = fotos.filter(f => f.credito).length;
    const generadas = fotos.filter(f => f.generada).length;
    const tipos = [publicas && `${publicas} de Wikimedia Commons con crédito`,
      generadas && `${generadas} generadas en tu PC`].filter(Boolean);
    return `Imágenes preparó ${fotos.length} ${fotos.length === 1 ? "imagen ilustrativa" : "imágenes ilustrativas"}${tipos.length ? ": " + tipos.join(" y ") : ""}.`
      + (resultado.aviso ? " " + resultado.aviso : "");
  }
  return resultado?.aviso ? "No hubo imágenes nuevas. Webs continúa con las opciones locales. " + resultado.aviso : "";
}

export function aplicarImagenesWeb(base = visualVacio(), resultado) {
  const visual = resultado?.visual;
  if (!visual) return base;
  return { portada: visual.portada ?? base.portada, galeria: visual.galeria.length ? visual.galeria : base.galeria };
}

