import { aplicarImagenesWeb, describirVisualWeb, prepararImagenesWeb } from "../../lib/oficina/imagenes-web.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, CheckCircle2, Loader2, RotateCw, Send } from "lucide-react";
import { dependenciasPendientes, ejecutarEncargo, esCambioDeHistorial, guardarEncargo, leerEncargo, leerHistorial, pedirMotor } from "./encargos.js";
import { consultaPublicaValida, consultaSolicitada, fuentesValidas, maxConsultaPublica } from "../../lib/oficina/consulta-publica.js";
import { leerPreferencias } from "@/lib/oficina/preferencias";
import Pieza from "./Pieza";
import MemoriaEquipo from "./MemoriaEquipo.jsx";
import { claveMemoria, contextoMemoria, leerMemoria, maxNota } from "../../lib/oficina/memoria-equipo.js";
import { conConsultaCrm } from "./consulta-crm.js";

const solicitar = conConsultaCrm(pedirMotor, async () => {
  const { localBrowserClient } = await import("@/lib/local/browser-client");
  return localBrowserClient.entities.Candidate;
});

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
  if (job.estado === "bloqueado") return job.borradorLocal ? "Borrador local listo · Encargo pendiente" : "Necesita atención";
  if (!activo) return "Por continuar";
  return job.estado === "planificando" ? "Asignando tareas" : "En curso";
}

export default function Encargos({ agentes, onOcupados, onEditarWeb, onAbrirBorradorLocal, children }) {
  const [objetivo, setObjetivo] = useState("");
  const [consultaNueva, setConsultaNueva] = useState("");
  const [consultasPendientes, setConsultasPendientes] = useState({});
  const [ambito,setAmbito] = useState("");
  const [memoria,setMemoria] = useState(null);
  const [aprendizaje,setAprendizaje] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [seleccion, setSeleccion] = useState(null);
  const [activo, setActivo] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const [bloqueos, setBloqueos] = useState([]);
  const [verTodas, setVerTodas] = useState(false);
  const [abrir, setAbrir] = useState(null);
  const [aviso, setAviso] = useState("");
  const [datoPendiente, setDatoPendiente] = useState({});
  const [listo, setListo] = useState(false);
  const peticion = useRef(null);
  // Persisted "ejecutando" survives a closed tab. A live Web Lock proves that another tab still owns the job.
  useEffect(() => {
    if (!navigator.locks?.query || !historial.some(j => ["ejecutando", "planificando"].includes(j.estado))) {
      setBloqueos([]);
      return;
    }
    let vigente = true;
    let consulta = false;
    async function consultar() {
      if (consulta) return;
      consulta = true;
      try {
        const { held } = await navigator.locks.query();
        if (vigente) setBloqueos(held.map(lock => lock.name));
      } catch {
        if (vigente) setBloqueos([]);
      } finally { consulta = false; }
    }
    consultar();
    const timer = window.setInterval(consultar, 2000);
    return () => { vigente = false; window.clearInterval(timer); };
  }, [historial]);
  const enCurso = useMemo(() => historial.flatMap(j => {
    if (j.estado !== "ejecutando" && j.estado !== "planificando") return [];
    if (j.id !== activo && !bloqueos.includes("bizradar-oficina-" + j.id)) return [];
    const pendiente = Number.isInteger(j.pasoActivo) ? j.tareas[j.pasoActivo] : j.tareas.find(t => !t.entrega);
    const agente = j.id === activo ? ocupado : j.generandoImagenes ? "imagenes" : j.estado === "planificando" ? "coordinador" : pendiente?.agente;
    return agente ? [{ id: j.id, agente, tarea: agente === "coordinador" ? j.objetivo : pendiente?.encargo ?? j.objetivo }] : [];
  }), [historial, activo, ocupado, bloqueos]);
  useEffect(() => {
    onOcupados?.([...new Set(enCurso.map(j => j.agente))]);
  }, [enCurso, onOcupados]);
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
    function cargarMemoria() {
      try { setMemoria(leerMemoria(window.localStorage)); } catch { setMemoria(null); }
    }
    function sincronizar(event) {
      if (esCambioDeHistorial(event.key)) cargar();
      if (event.key === null || event.key === claveMemoria) cargarMemoria();
    }
    cargar();
    cargarMemoria();
    window.addEventListener("storage", sincronizar);
    return () => {
      window.removeEventListener("storage", sincronizar);
      peticion.current?.abort();
    };
  }, []);

  const job = historial.find(item => item.id === seleccion) ?? historial[0];
  const nombres = new Map(agentes.map(a => [a.id, a.nombre]));
  const entregadas = job?.tareas.filter(t => t.entrega).length ?? 0;
  const paso = Number.isInteger(job?.pasoActivo) ? job.pasoActivo : job?.tareas.findIndex(t => !t.entrega);
  const nombreAgente = t => nombres.get(t.agente) ?? t.agente;
  const ejecutando = enCurso.some(j => j.id === job?.id);
  const entregas = historial.flatMap(j => j.tareas.flatMap((t, i) => t.entrega ? [{ id: j.id, tarea: t, indice: i, objetivo: j.objetivo }] : []));
  useEffect(() => {
    if (!abrir || job?.id !== abrir.id) return;
    const nodo = document.getElementById("oficina-entrega-" + abrir.indice);
    if (nodo) {
      const detalle = nodo.querySelector("details");
      if (detalle) detalle.open = true;
      nodo.focus();
    }
    setAbrir(null);
  }, [abrir, job?.id]);

  function actualizarMemoria(transformar) {
    const storage = window.localStorage;
    const next = transformar(leerMemoria(storage));
    storage.setItem(claveMemoria,JSON.stringify(next));
    setMemoria(next);
  }

  async function iniciar(original, datoNuevo, consultaNuevaPendiente) {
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
        const anterior = previo ?? original;
        const tema = consultaNuevaPendiente?.trim() ? consultaPublicaValida(consultaNuevaPendiente.trim()) : "";
        if (consultaNuevaPendiente?.trim() && !tema) throw new Error("Usa solo un tema breve y público, sin contactos, claves ni enlaces.");
        const encargo = {
          ...anterior,
          ...(datoNuevo !== undefined && { datoAdicional: datoNuevo.trim() }),
          ...(consultaNuevaPendiente !== undefined && { consultaPublica: tema }),
          ...(consultaNuevaPendiente !== undefined && tema !== anterior.consultaPublica && { investigacion: null, errorBusqueda: "" }),
        };
        let notas = "";
        if (encargo.cuaderno) {
          const actual = leerMemoria(storage);
          if (!actual.cuadernos.some(c => c.id === encargo.cuaderno)) throw new Error("No se encontró el cuaderno de este encargo.");
          notas = contextoMemoria(actual, encargo.cuaderno, encargo.objetivo);
        }
        await ejecutarEncargo(encargo, {
          memoria:notas,
          agentes: new Set(agentes.map(({ id }) => id)), signal: controller.signal,
          actividad: setOcupado, solicitar, prepararImagenes: prepararImagenesWeb, preferencias: leerPreferencias,
          registrar: item => {
            guardarEncargo(storage, item);
            setHistorial(actual => [item, ...actual.filter(v => v.id !== item.id)].sort((a, b) => b.creado - a.creado));
            if (primeraEscritura) {
              setSeleccion(item.id);
              if (!previo) { setObjetivo(""); setAmbito(""); setConsultaNueva(""); }
              if (consultaNuevaPendiente !== undefined) setConsultasPendientes(actual => {
                const next = { ...actual };
                delete next[item.id];
                return next;
              });
              if (datoNuevo !== undefined) setDatoPendiente(actual => {
                const next = { ...actual };
                delete next[item.id];
                return next;
              });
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
    const cuaderno = memoria?.cuadernos.find(c=>c.id === ambito);
    if (ambito && !cuaderno) { setAviso("Selecciona un cuaderno disponible o elige Sin memoria."); return; }
    const tema = consultaNueva.trim() ? consultaPublicaValida(consultaNueva.trim()) : consultaSolicitada(texto);
    if (consultaNueva.trim() && !tema) { setAviso("Usa solo un tema breve y público, sin contactos, claves ni enlaces."); return; }
    const previo = historial.find(item => item.objetivo === texto && (item.cuaderno ?? "") === ambito &&
      (item.consultaPublica ?? consultaSolicitada(item.objetivo)) === tema && item.estado !== "completo");
    iniciar(previo ?? { id: crypto.randomUUID(), objetivo: texto, creado: Date.now(), tareas: [], estado: "planificando",
      cuaderno:cuaderno?.id ?? "", nombreCuaderno:cuaderno?.nombre ?? "", consultaPublica: tema });
  }

  return <section className="space-y-4" aria-label="Encargos y entregas">
    <div className="grid gap-4 md:grid-cols-2">
      <section className={card} aria-labelledby="oficina-en-curso">
        <h2 id="oficina-en-curso" className="text-lg font-semibold">Trabajando ahora</h2>
        <div className="mt-2 text-sm" role="status">
          {enCurso.length ? enCurso.map(j => <p key={j.id} className="break-words py-1"><strong>{nombres.get(j.agente) ?? j.agente}</strong> · {j.tarea}</p>)
            : listo ? "Ningún agente en ejecución." : "Consultando actividad…"}
        </div>
      </section>
      <section className={card} aria-labelledby="oficina-entregas-listas">
        <h2 id="oficina-entregas-listas" className="text-lg font-semibold">Entregas listas ({entregas.length})</h2>
        {entregas.length ? <>
          <ul className="mt-2 space-y-2">{(verTodas ? entregas : entregas.slice(0, 3)).map(e => <li key={e.id + "-" + e.indice}>
            <button type="button" className="text-left text-sm hover:underline" onClick={() => {
              setSeleccion(e.id);
              setAbrir(e);
            }}>
              <strong>{nombres.get(e.tarea.agente) ?? e.tarea.agente}</strong> · {e.tarea.encargo}
              <span className="block text-xs text-muted-foreground">{e.objetivo}</span>
            </button>
          </li>)}</ul>
          {entregas.length > 3 && <button className={secundario + " mt-2"} type="button" onClick={() => setVerTodas(v => !v)}>{verTodas ? "Ver menos" : "Ver todas las entregas"}</button>}
        </> : <p className="mt-2 text-sm text-muted-foreground">Todavía no hay entregas guardadas.</p>}
      </section>
    </div>
    {children}
    <MemoriaEquipo memoria={memoria} actualizar={actualizarMemoria} aprendizaje={aprendizaje} />
    <form className={card} onSubmit={enviar}>
      <label htmlFor="oficina-objetivo" className="block font-semibold text-lg">Pide un encargo al coordinador</label>
      <textarea id="oficina-objetivo" value={objetivo} onChange={event => setObjetivo(event.target.value)} maxLength={4000}
        placeholder="Por ejemplo: Muéstrame los negocios del CRM."
        rows={3} className="mt-3 block w-full resize-y rounded-xl border border-input bg-background p-3 text-sm focus-visible:outline-ring" />
      <label htmlFor="oficina-consulta-publica" className="mt-3 block text-sm font-medium">Tema público para buscar si falla Ollama (opcional)</label>
      <input id="oficina-consulta-publica" aria-describedby="oficina-privacidad-busqueda" className="mt-1 block w-full rounded-lg border border-input bg-background p-2 text-sm"
        value={consultaNueva} disabled={Boolean(activo)} maxLength={maxConsultaPublica} onChange={e => setConsultaNueva(e.target.value)} placeholder="Ejemplo: gestión de citas para peluquerías" />
      <p id="oficina-privacidad-busqueda" className="mt-1 text-xs text-muted-foreground">Solo este tema, o una línea «Busca en internet: …», se envía al buscador. No incluyas datos privados.</p>
      <label htmlFor="oficina-ambito" className="mt-3 block text-sm font-medium">Memoria que usará este encargo</label>
      <select id="oficina-ambito" className="mt-1 rounded-lg border border-input bg-background p-2 text-sm" value={ambito}
        disabled={Boolean(activo) || !memoria} onChange={e=>setAmbito(e.target.value)}>
        <option value="">Sin memoria</option>
        {memoria?.cuadernos.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
      </select>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Ollama local · Alternativa sin IA para webs compatibles · Historial en este navegador</p>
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
      <p className="text-sm text-muted-foreground">Cuaderno: {job.nombreCuaderno || "Sin memoria"}.</p>
      <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        {activo === job.id ? <Loader2 className="animate-spin" size={16} aria-hidden="true" /> : job.estado === "completo" && <CheckCircle2 size={16} aria-hidden="true" />}
        {tituloEstado(job, ejecutando)}
        {job.tareas.length > 0 && <span className="text-muted-foreground">· {entregadas} de {job.tareas.length} entregadas</span>}
      </div>
      {activo === job.id && <p className="mt-1 text-xs text-muted-foreground">Mantén la oficina abierta durante la ejecución. Si sales, podrás continuar desde la última entrega guardada.</p>}
      {job.error && <div role="alert" className="my-3 rounded-xl border border-border bg-muted p-3 text-sm">
        <p><strong>No se pudo repartir el encargo.</strong> {job.error}</p>
        {entregadas > 0 && <p className="mt-1">Las entregas anteriores siguen guardadas. No se repetirán al continuar.</p>}
      </div>}
      {((job.generandoImagenes && ejecutando) || describirVisualWeb(job.imagenesWeb)) && <p className="my-2 text-sm" role="status">
        {job.generandoImagenes && ejecutando ? "Imágenes busca fotos con permiso y genera las que falten antes de pasar a Webs…" : describirVisualWeb(job.imagenesWeb)}
      </p>}
      {job.borradorLocal && job.estado !== "completo" && <section className="my-3 rounded-xl border border-border p-3 text-sm" aria-label="Alternativa local">
        <h3 className="font-semibold">Web preparada sin Ollama</h3>
        <p>Se guardó un borrador editable: {job.borradorLocal.pagina.titulo}. El resto del encargo sigue pendiente.</p>
        {job.borradorLocal.reservas && <p className="mt-1">El botón «Reservar cita» está preparado, pero no admite citas hasta añadir el enlace de una agenda de reservas.</p>}
        {onAbrirBorradorLocal && <button className={secundario + " mt-2"} type="button" onClick={() => onAbrirBorradorLocal({ ...job.borradorLocal.pagina, visual: aplicarImagenesWeb(job.borradorLocal.pagina.visual, job.imagenesWeb) })}>
          Abrir borrador local en el editor
        </button>}
      </section>}
      {activo === job.id && job.buscandoFuentes && <p role="status" className="mt-2 text-sm">Buscando fuentes públicas de respaldo…</p>}
      {job.errorBusqueda && <p role="alert" className="my-2 text-sm">{job.errorBusqueda}</p>}
      {job.investigacion && <section className="my-3 rounded-xl border border-border p-3 text-sm" aria-label="Fuentes públicas de respaldo">
        <h3 className="font-semibold">Fuentes públicas de respaldo · {job.investigacion.proveedor}</h3>
        <p>Consulta: {job.investigacion.consulta}. Son referencias para revisar, no una tarea completada.</p>
        {job.investigacion.aviso && <p>{job.investigacion.aviso}</p>}
        {fuentesValidas(job.investigacion.fuentes).length ? <ul className="mt-2 list-disc pl-5">
          {fuentesValidas(job.investigacion.fuentes).map(f => <li key={f.url}>
            <a className="underline" href={f.url} target="_blank" rel="noopener noreferrer">{f.titulo}</a>
          </li>)}
        </ul> : <p>No se encontraron enlaces para este tema. Prueba con un tema más concreto.</p>}
      </section>}
      {job.estado === "bloqueado" && !ejecutando && <div className="mt-3">
        <label htmlFor="oficina-dato-pendiente" className="block text-sm font-medium">Añadir un dato para continuar (opcional)</label>
        <textarea id="oficina-dato-pendiente" maxLength={1000} rows={2} className="mt-1 block w-full rounded-lg border border-input bg-background p-2 text-sm"
          value={datoPendiente[job.id] ?? job.datoAdicional ?? ""} disabled={Boolean(activo)}
          onChange={e => setDatoPendiente(v => ({ ...v, [job.id]: e.target.value }))}
          placeholder="Por ejemplo: el barrio es Sants. No pegues claves ni contraseñas." />
        <label htmlFor="oficina-consulta-pendiente" className="mt-2 block text-sm font-medium">Tema público de respaldo (opcional)</label>
        <input id="oficina-consulta-pendiente" maxLength={maxConsultaPublica} disabled={Boolean(activo)}
          className="mt-1 block w-full rounded-lg border border-input bg-background p-2 text-sm"
          value={consultasPendientes[job.id] ?? job.consultaPublica ?? consultaSolicitada(job.objetivo)}
          onChange={e => setConsultasPendientes(v => ({ ...v, [job.id]: e.target.value }))} placeholder="Solo este tema se envía al buscador" />
      </div>}
      {job.estado !== "completo" && !ejecutando && <button type="button" className={secundario + " mt-3"} disabled={Boolean(activo) || !listo} onClick={() => iniciar(job, datoPendiente[job.id] ?? job.datoAdicional ?? "", consultasPendientes[job.id])}>
        <RotateCw size={14} aria-hidden="true" />{job.tareas.length ? "Continuar tareas pendientes" : "Reintentar planificación"}
      </button>}
      <ol className="mt-4 space-y-3">
        {job.tareas.map((tarea, index) => {
          const espera = dependenciasPendientes(job.tareas, index);
          const trabajando = ejecutando && index === paso;
          const estado = tarea.entrega ? "Entregado" : trabajando ? "Trabajando" : espera.length ? "En espera" :
            tarea.parcial ? "Borrador parcial" : tarea.problema ? "Necesita atención" : "Pendiente";
          return <li key={index} tabIndex={-1} id={"oficina-entrega-" + index} className="scroll-mt-20 rounded-xl border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{nombres.get(tarea.agente) ?? tarea.agente}</h3>
            <span className="text-xs text-muted-foreground">{estado}</span>
          </div>
          <p className="mt-1 break-words text-sm text-muted-foreground">{tarea.encargo}</p>
          {!tarea.entrega && espera.length > 0 && <p className="mt-2 text-sm">Espera estas entregas: {espera.map(n => `${n}. ${job.tareas[n - 1] ? nombreAgente(job.tareas[n - 1]) : "Tarea anterior"}`).join(", ")}.</p>}
          {!tarea.entrega && tarea.problema && <div className="my-2 rounded-lg bg-muted p-3 text-sm">
            <p><strong>Problema:</strong> {tarea.problema}</p>
            <p><strong>Cómo seguir:</strong> {tarea.siguientePaso}</p>
          </div>}
          {!tarea.entrega && tarea.parcial && <details className="mt-2 text-sm">
            <summary className="cursor-pointer">Ver avance guardado</summary>
            <Pieza agente={tarea.agente} entrega={tarea.parcial} onEditarWeb={onEditarWeb && (pieza => onEditarWeb(pieza, job.objetivo, job.imagenesWeb))} />
            <p className="my-2 whitespace-pre-wrap break-words">{tarea.notas || tarea.parcial}</p>
          </details>}
          {tarea.entrega && <Pieza agente={tarea.agente} entrega={tarea.entrega} onEditarWeb={onEditarWeb && (pieza => onEditarWeb(pieza, job.objetivo, job.imagenesWeb))} />}
          {tarea.entrega && <details className="mt-2 text-sm">
            <summary className="w-fit cursor-pointer font-semibold">Ver texto de la entrega <ArrowUpRight size={13} className="inline" aria-hidden="true" /></summary>
            <p className="my-3 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3">{tarea.entrega}</p>
            <button type="button" className={secundario} onClick={() => descargar(tarea, index)}><ArrowDownToLine size={14} aria-hidden="true" />Descargar texto</button>
            <button type="button" className={secundario+" ml-2"} disabled={!memoria} onClick={() => setAprendizaje({
              cuaderno:job.cuaderno, texto:tarea.entrega.trim().slice(0,maxNota),
              origen:(nombres.get(tarea.agente) ?? tarea.agente)+" · "+job.objetivo.slice(0,65),
            })}>Preparar nota para la memoria</button>
          </details>}
        </li>;
        })}
      </ol>
    </div>}
  </section>;
}



