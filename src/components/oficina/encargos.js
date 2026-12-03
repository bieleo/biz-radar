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

// Each finished step is persisted before the next request, including after a retry.
export async function ejecutarEncargo(initial, { solicitar, registrar, actividad, agentes, signal, preferencias, memoria = "" }) {
  let job = initial;
  async function persistir(changes) {
    signal.throwIfAborted();
    job = { ...job, ...changes };
    await registrar(job);
  }
  try {
    if (!job.tareas.length) {
      actividad("coordinador");
      await persistir({ estado: "planificando", error: "" });
      const { tareas } = await solicitar("plan", { objetivo: job.objetivo, ...(memoria && { memoria }) }, signal);
      if (!Array.isArray(tareas) || !tareas.length || tareas.length > 8 ||
          tareas.some(t => !agentes.has(t?.agente) || typeof t.encargo !== "string" || !t.encargo.trim() || t.encargo.length > 2000)) {
        throw new MotorNoDisponible("El coordinador devolvió un plan que no se puede ejecutar.");
      }
      await persistir({ tareas: tareas.map(({ agente, encargo }) => ({ agente, encargo, entrega: "" })) });
    }
    for (let index = 0; index < job.tareas.length; index++) {
      const tarea = job.tareas[index];
      if (tarea.entrega) continue;
      actividad(tarea.agente);
      await persistir({ estado: "ejecutando", error: "" });
      const { entrega } = await solicitar("ejecutar", {
        objetivo: job.objetivo,
        agente: tarea.agente,
        encargo: tarea.encargo,
        preferencias: preferencias(tarea.agente),
        contexto: contextoPrevio(job.tareas.slice(0, index)),
        ...(memoria && { memoria }),
      }, signal);
      if (typeof entrega !== "string" || !entrega.trim()) throw new MotorNoDisponible("El especialista no devolvió una entrega.");
      await persistir({ tareas: job.tareas.map((item, i) => i === index ? { ...item, entrega } : item) });
    }
    await persistir({ estado: "completo", error: "" });
  } catch (error) {
    if (signal.aborted) return;
    const motorDetenido = error instanceof MotorNoDisponible;
    const borrador = !job.borradorLocal && motorDetenido && !job.tareas.some(t => t.agente === "webs" && leerPieza(t.entrega))
      ? borradorWebLocal(job.objetivo) : null;
    await persistir({
      estado: "bloqueado",
      error: motorDetenido && !borrador && !job.borradorLocal
        ? error.message + " No hay una alternativa local verificada para este encargo."
        : error.message,
      ...(borrador && { borradorLocal: borrador }),
    });
  }
}
