import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, CheckCircle2, Loader2, RotateCw, Send } from "lucide-react";
import { ejecutarEncargo, esCambioDeHistorial, guardarEncargo, leerEncargo, leerHistorial, pedirMotor } from "./encargos.js";
import { leerPreferencias } from "@/lib/oficina/preferencias";
import Pieza from "./Pieza";

const card = "min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-5";
const secundario = "inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50";

function descargar(tarea, index) {
  const url = URL.createObjectURL(new Blob([tarea.entrega], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "entrega-" + (index + 1) + "-" + tarea.agente + ".txt";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function tituloEstado(job, activo) {
  if (job.estado === "completo") return "Completado";
  if (job.estado === "bloqueado") return "Necesita atención";
  if (!activo) return "Por continuar";
  return job.estado === "planificando" ? "Asignando tareas" : "En curso";
}

export default function Encargos({ agentes, onOcupados }) {
  const [objetivo, setObjetivo] = useState("");
  const [historial, setHistorial] = useState([]);
  const [seleccion, setSeleccion] = useState(null);
  const [activo, setActivo] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const [aviso, setAviso] = useState("");
  const [listo, setListo] = useState(false);
  const peticion = useRef(null);
  const publicarOcupados = useRef(onOcupados);
  useEffect(() => { publicarOcupados.current = onOcupados; }, [onOcupados]);
  useEffect(() => {
    publicarOcupados.current?.(ocupado ? [ocupado] : []);
    return () => { if (ocupado) publicarOcupados.current?.([]); };
  }, [ocupado]);
  useEffect(() => {
    function cargar() {
      try {
        setHistorial(leerHistorial(window.localStorage));
        setListo(true);
      } catch {
        setListo(false);
        setAviso("No se puede leer el historial local en este navegador. Comprueba el acceso al almacenamiento.");
      }
    }
    function sincronizar(event) { if (esCambioDeHistorial(event.key)) cargar(); }
    cargar();
    window.addEventListener("storage", sincronizar);
    return () => {
      window.removeEventListener("storage", sincronizar);
      peticion.current?.abort();
    };
  }, []);

  const job = historial.find(item => item.id === seleccion) ?? historial[0];
  const nombres = new Map(agentes.map(a => [a.id, a.nombre]));
  const entregadas = job?.tareas.filter(t => t.entrega).length ?? 0;
  const paso = job?.tareas.findIndex(t => !t.entrega);

  async function iniciar(original) {
    if (peticion.current) return;
    const controller = new AbortController();
    peticion.current = controller;
    setActivo(original.id);
    setAviso("");
    try {
      const procesar = async () => {
        const storage = window.localStorage;
        const previo = leerEncargo(storage, original.id);
        if (previo?.estado === "completo") return;
        let primeraEscritura = true;
        await ejecutarEncargo(previo ?? original, {
          agentes: new Set(agentes.map(({ id }) => id)), signal: controller.signal,
          actividad: setOcupado, solicitar: pedirMotor, preferencias: leerPreferencias,
          registrar: item => {
            guardarEncargo(storage, item);
            setHistorial(actual => [item, ...actual.filter(v => v.id !== item.id)].sort((a, b) => b.creado - a.creado));
            if (primeraEscritura) {
              setSeleccion(item.id);
              if (!previo) setObjetivo("");
              primeraEscritura = false;
            }
          },
        });
      };
      if (navigator.locks) {
        await navigator.locks.request("bizradar-oficina-" + original.id, { ifAvailable: true }, lock => {
          if (!lock) throw new Error("Este encargo se está ejecutando en otra pestaña.");
          return procesar();
        });
      } else {
        await procesar();
      }
    } catch (error) {
      if (!controller.signal.aborted) setAviso(error.name === "QuotaExceededError"
        ? "El almacenamiento del navegador está lleno. El encargo se ha detenido en el último paso guardado."
        : error.message);
    } finally {
      peticion.current = null;
      if (!controller.signal.aborted) {
        setOcupado(null);
        setActivo(null);
      }
    }
  }

  function enviar(event) {
    event.preventDefault();
    const texto = objetivo.trim();
    if (!texto || !listo || peticion.current) return;
    const previo = historial.find(item => item.objetivo === texto && item.estado !== "completo");
    iniciar(previo ?? { id: crypto.randomUUID(), objetivo: texto, creado: Date.now(), tareas: [], estado: "planificando" });
  }

  return <section className="space-y-4" aria-label="Encargos y entregas">
    <form className={card} onSubmit={enviar}>
      <label htmlFor="oficina-objetivo" className="block font-semibold text-lg">Pide un encargo al coordinador</label>
      <textarea id="oficina-objetivo" value={objetivo} onChange={event => setObjetivo(event.target.value)} maxLength={4000}
        placeholder="Por ejemplo, prepara una propuesta de campaña para una peluquería del Eixample."
        rows={3} className="mt-3 block w-full resize-y rounded-xl border border-input bg-background p-3 text-sm focus-visible:outline-ring" />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Ollama local · Historial en este navegador</p>
        <button type="submit" disabled={!listo || !objetivo.trim() || Boolean(activo)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          <Send size={15} aria-hidden="true" />Enviar encargo
        </button>
      </div>
    </form>
    {aviso && <p role="alert" className="rounded-lg border border-border bg-accent p-3 text-sm">{aviso}</p>}
    {historial.length > 0 && <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Encargos y entregas</h2>
        <select aria-label="Elegir encargo del historial" className="max-w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm sm:max-w-xs"
          value={job.id} onChange={event => setSeleccion(event.target.value)}>
          {historial.map(item => <option key={item.id} value={item.id}>{new Date(item.creado).toLocaleDateString("es-ES")} · {item.objetivo.slice(0, 76)}</option>)}
        </select>
      </div>
      <p className="my-3 whitespace-pre-wrap break-words font-medium">{job.objetivo}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        {activo === job.id ? <Loader2 className="animate-spin" size={16} aria-hidden="true" /> : job.estado === "completo" && <CheckCircle2 size={16} aria-hidden="true" />}
        {tituloEstado(job, activo === job.id)}
        {job.tareas.length > 0 && <span className="text-muted-foreground">· {entregadas} de {job.tareas.length} entregadas</span>}
      </div>
      {activo === job.id && <p className="mt-1 text-xs text-muted-foreground">Mantén la oficina abierta durante la ejecución. Si sales, podrás continuar desde la última entrega guardada.</p>}
      {job.error && <p role="alert" className="my-3 rounded-xl border border-border bg-muted p-3 text-sm">{job.error}</p>}
      {job.estado !== "completo" && activo !== job.id && <button type="button" className={secundario + " mt-3"} disabled={Boolean(activo) || !listo} onClick={() => iniciar(job)}>
        <RotateCw size={14} aria-hidden="true" />{job.tareas.length ? "Continuar desde el paso pendiente" : "Reintentar planificación"}
      </button>}
      <ol className="mt-4 space-y-3">
        {job.tareas.map((tarea, index) => <li key={index} className="rounded-xl border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{nombres.get(tarea.agente) ?? tarea.agente}</h3>
            <span className="text-xs text-muted-foreground">{tarea.entrega ? "Entregado" : index === paso && activo === job.id ? "Trabajando" : "Pendiente"}</span>
          </div>
          <p className="mt-1 break-words text-sm text-muted-foreground">{tarea.encargo}</p>
          {tarea.entrega && <Pieza agente={tarea.agente} entrega={tarea.entrega} />}
          {tarea.entrega && <details className="mt-2 text-sm">
            <summary className="w-fit cursor-pointer font-semibold">Ver texto de la entrega <ArrowUpRight size={13} className="inline" aria-hidden="true" /></summary>
            <p className="my-3 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3">{tarea.entrega}</p>
            <button type="button" className={secundario} onClick={() => descargar(tarea, index)}><ArrowDownToLine size={14} aria-hidden="true" />Descargar texto</button>
          </details>}
        </li>)}
      </ol>
    </div>}
  </section>;
}
