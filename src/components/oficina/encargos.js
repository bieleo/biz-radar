import { quiereImagenesWeb } from "../../lib/oficina/imagenes-web.js";
import { consultaPublicaValida, consultaSolicitada, fuentesValidas, resumirFuentes } from "../../lib/oficina/consulta-publica.js";
import { leerPieza } from "./piezas.js";
import { borradorWebLocal } from "../../lib/oficina/alternativas-locales.js";

export class MotorNoDisponible extends Error {}

const prefix = "bizradar.oficina.encargo.v1.";

export function leerEncargo(storage, id) {
  const raw = storage.getItem(prefix + id);
  if (!raw) return null;
  const job = JSON.parse(raw);
  if (job?.id !== id || typeof job.objetivo !== "string" || !Array.isArray(job.tareas)) {
    throw new Error("Este encargo tiene un formato que la oficina no puede leer.");
  }
  return job;
}

export function leerHistorial(storage) {
  const jobs = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key?.startsWith(prefix)) jobs.push(leerEncargo(storage, key.slice(prefix.length)));
  }
  return jobs.sort((a, b) => b.creado - a.creado);
}

export function guardarEncargo(storage, job) {
  storage.setItem(prefix + job.id, JSON.stringify(job));
}

export function esCambioDeHistorial(key) {
  return key === null || key.startsWith(prefix);
}

export async function pedirMotor(accion, payload, signal) {
  let response;
  try {
    response = await fetch("/api/oficina/" + accion, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new MotorNoDisponible("Se perdió la conexión con el motor de Biz Radar.");
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    const TipoError = response.ok || response.status === 404 || response.status >= 500 ? MotorNoDisponible : Error;
    throw new TipoError("El motor de la oficina no está disponible en esta dirección.");
  }
  const TipoError = response.ok || response.status === 502 || response.status === 503 || response.status === 504 ? MotorNoDisponible : Error;
  let result;
  try { result = await response.json(); } catch {
    signal.throwIfAborted();
    throw new TipoError("El motor no devolvió una respuesta legible.");
  }
  if (!response.ok) throw new TipoError(result?.error || "El motor no pudo completar la petición.");
  return result;
}

function contextoPrevio(tareas) {
  if (!tareas.length) return "";
  const capacidad = Math.floor(16000 / tareas.length) - 2;
  return tareas.map(({ agente, entrega }) => {
    const texto = agente + "\n" + entrega;
    return texto.length > capacidad ? texto.slice(0, capacidad - 1) + "…" : texto;
  }).join("\n\n");
}

// Saved plans from older versions were sequential. Do not guess missing dependencies.
export function dependenciasPendientes(tareas, index) {
  const refs = tareas[index].dependeDe ?? tareas.slice(0, index).map((_, i) => i + 1);
  return refs.filter(n => !tareas[n - 1]?.entrega);
}

function dependenciasValidas(tarea, index) {
  const d = tarea.dependeDe;
  return d === undefined || (Array.isArray(d) && d.length <= index && new Set(d).size === d.length &&
    d.every(n => Number.isInteger(n) && n > 0 && n <= index));
}

function sugerir(error) {
  const msg = error?.message || "Fallo sin un diagnóstico del motor local.";
  const siguientePaso = /abre ollama|ollama no responde|se perdió la conexión|no está disponible/i.test(msg)
    ? "Comprueba que Biz Radar y Ollama están abiertos en este PC."
    : /modelo|HTTP/i.test(msg) ? "En Oficina, comprueba el modelo local y vuelve a intentar ese paso."
    : /tiempo|interrum/i.test(msg) ? "Revisa si Ollama sigue abierto; vuelve a intentar solo el paso pendiente."
    : /respuesta incompleta|no devolvió/i.test(msg) ? "El motor no entregó un resultado usable. Comprueba el modelo local y vuelve a intentar este paso; no se repetirá lo anterior."
    : "Revisa la causa indicada antes de volver a intentar este paso.";
  return { problema: msg, siguientePaso };
}

// Save each result in isolation; a failure never discards earlier deliveries.
export async function ejecutarEncargo(initial, { solicitar, registrar, actividad, agentes, signal, preferencias, memoria = "", prepararImagenes }) {
  let job = initial;
  const datoAdicional = initial.datoAdicional || "";
  const consulta = initial.consultaPublica === undefined ? consultaSolicitada(initial.objetivo) : consultaPublicaValida(initial.consultaPublica);
  const investigacionValida = job.investigacion?.consulta === consulta ? job.investigacion : null;
  const contextoPublico = resumirFuentes(investigacionValida?.fuentes);
  async function persistir(changes) {
    signal.throwIfAborted();
    const next = { ...job, ...changes };
    await registrar(next);
    job = next;
  }
  async function detener(error, motorDetenido) {
    const borrador = !job.borradorLocal && motorDetenido && !job.tareas.some(t => t.agente === "webs" && leerPieza(t.entrega))
      ? borradorWebLocal(job.objetivo) : null;
    const buscar = motorDetenido && consulta && !contextoPublico;
    await persistir({
      estado: "bloqueado", pasoActivo: null, error, buscandoFuentes: Boolean(buscar),
      ...(borrador && { borradorLocal: borrador }),
      ...(job.investigacion && !investigacionValida && { investigacion: null }),
      ...(buscar && { errorBusqueda: "" }),
    });
    if (!buscar) return;
    let investigacion;
    let errorBusqueda = "";
    try {
      // Only the approved topic is sent, never the task, notebook, deliveries or CRM.
      const resultado = await solicitar("fuentes-publicas", { consulta }, signal);
      if (!["Wikipedia", "SearXNG"].includes(resultado?.proveedor) || !Array.isArray(resultado?.fuentes)) {
        throw new Error("La búsqueda pública no devolvió resultados utilizables.");
      }
      investigacion = { consulta, proveedor: resultado.proveedor, fuentes: fuentesValidas(resultado.fuentes),
        aviso: typeof resultado.aviso === "string" ? resultado.aviso.slice(0, 250) : "" };
    } catch (e) {
      if (signal.aborted) return;
      errorBusqueda = e?.message || "No se pudo consultar la fuente pública.";
    }
    await persistir({ buscandoFuentes: false, investigacion: investigacion ?? null, errorBusqueda });
  }
  if (prepararImagenes && !job.tareas.some(t => t.agente === "webs" && t.entrega) &&
      !job.imagenesWeb?.visual?.portada && !job.imagenesWeb?.visual?.galeria?.length &&
      quiereImagenesWeb(job.objetivo)) {
    actividad("imagenes");
    await persistir({ estado: job.tareas.length ? "ejecutando" : "planificando", pasoActivo: null, generandoImagenes: true });
    let imagenesWeb;
    try {
      imagenesWeb = await prepararImagenes(job.objetivo, signal);
    } catch (e) {
      if (signal.aborted) return;
      imagenesWeb = { aviso: e.message || "No se pudo preparar la fase de imágenes." };
    }
    if (signal.aborted) return;
    try {
      await persistir({ imagenesWeb, generandoImagenes: false });
    } catch (e) {
      if (e.name !== "QuotaExceededError") throw e;
      await persistir({ imagenesWeb: { aviso: "No queda espacio para guardar las imágenes en el navegador." }, generandoImagenes: false });
    }
  }
  if (!job.tareas.length) {
    actividad("coordinador");
    await persistir({ estado: "planificando", pasoActivo: null, error: "" });
    let plan;
    try {
      const { tareas } = await solicitar("plan", { objetivo: job.objetivo, ...(datoAdicional && { datoAdicional }), ...(contextoPublico && { fuentesPublicas: contextoPublico }), ...(memoria && { memoria }) }, signal);
      if (!Array.isArray(tareas) || !tareas.length || tareas.length > 8 ||
          tareas.some((t, i) => !agentes.has(t?.agente) || typeof t.encargo !== "string" ||
            !t.encargo.trim() || t.encargo.length > 2000 || !dependenciasValidas(t, i))) {
        throw new MotorNoDisponible("El coordinador devolvió un plan que no se puede ejecutar.");
      }
      plan = tareas.map(({ agente, encargo, dependeDe }) => ({
        agente, encargo, entrega: "", ...(dependeDe !== undefined && { dependeDe }),
      }));
    } catch (error) {
      if (!signal.aborted) {
        const { problema, siguientePaso } = sugerir(error);
        const offline = error instanceof MotorNoDisponible;
        const sinAlternativa = offline && !job.borradorLocal && !borradorWebLocal(job.objetivo)
          ? " No hay una alternativa local verificada para planificar este encargo." : "";
        await detener(problema + " " + siguientePaso + sinAlternativa, offline);
      }
      return;
    }
    await persistir({ tareas: plan });
  }
  let motorDetenido = false;
  for (let index = 0; index < job.tareas.length; index++) {
    const tarea = job.tareas[index];
    if (tarea.entrega || dependenciasPendientes(job.tareas, index).length) continue;
    if (signal.aborted) return;
    actividad(tarea.agente);
    await persistir({ estado: "ejecutando", pasoActivo: index, error: "" });
    let cambios;
    try {
      const { entrega, problema, siguientePaso, notas } = await solicitar("ejecutar", {
        objetivo: job.objetivo, agente: tarea.agente, encargo: tarea.encargo,
        preferencias: preferencias(tarea.agente),
        contexto: contextoPrevio(job.tareas.slice(0, index).filter(t => t.entrega)),
        ...(contextoPublico && { fuentesPublicas: contextoPublico }),
        ...(tarea.parcial && { borradorPrevio: tarea.parcial.slice(0, 2500) }),
        ...(tarea.problema && { incidenciaPrevia: tarea.problema.slice(0, 600) }),
        ...(datoAdicional && { datoAdicional }),
        ...(memoria && { memoria }),
      }, signal);
      if (typeof problema === "string" && problema.trim() && typeof siguientePaso === "string" && siguientePaso.trim()) {
        cambios = {
          problema, siguientePaso,
          parcial: typeof entrega === "string" && entrega.trim() ? entrega : tarea.parcial ?? "",
          notas: typeof notas === "string" ? notas : tarea.notas ?? "",
        };
        motorDetenido = true;
      } else {
        if (typeof entrega !== "string" || !entrega.trim()) throw new MotorNoDisponible("El especialista no devolvió una entrega.");
        cambios = { entrega, problema: "", siguientePaso: "", parcial: "", notas: "" };
      }
    } catch (error) {
      if (signal.aborted) return;
      cambios = sugerir(error);
      motorDetenido ||= error instanceof MotorNoDisponible;
    }
    await persistir({ tareas: job.tareas.map((item, i) => i === index ? { ...item, ...cambios } : item) });
  }
  if (signal.aborted) return;
  const pendientes = job.tareas.filter(t => !t.entrega);
  if (!pendientes.length) {
    await persistir({ estado: "completo", pasoActivo: null, buscandoFuentes: false, error: "", ...(job.investigacion && !investigacionValida && { investigacion: null, errorBusqueda: "" }) });
  } else {
    await detener("", motorDetenido);
  }
}

