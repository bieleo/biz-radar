import { useEffect, useRef, useState } from "react";
import { actualizarDemo, buscarCaso, casosAtencion, citaOcupada, claveDemo, horaDemo, leerDemo, maxRespuesta, plantilla, registro } from "../../lib/oficina/atencion-demo.js";
import { MotorNoDisponible, pedirMotor } from "./encargos.js";

const btn = "rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-40";
export default function BandejaPruebas() {
  const [data,setData] = useState(null);
  const [id,setId] = useState("cita");
  const [texto,setTexto] = useState("");
  const [status,setStatus] = useState("");
  const [activo,setActivo] = useState(false);
  const flight = useRef(null);
  const ejemplo = buscarCaso(id);
  const caso = data && registro(data,id);
  const conflicto = data && citaOcupada(data,id);
  const sinGuardar = Boolean(caso && texto !== caso.borrador);

  useEffect(() => {
    try {
      const actual = leerDemo(window.localStorage);
      setData(actual);
      setTexto(registro(actual,"cita").borrador);
    } catch { setStatus("No se pudo leer el almacenamiento local de la demo."); }
    return () => flight.current?.abort();
  }, []);

  function guardar(accion,value = "",mensaje = "Guardado en la demo.") {
    try {
      const stored = leerDemo(window.localStorage);
      if (JSON.stringify(stored) !== JSON.stringify(data)) {
        throw new Error("Otra pestaña cambió la demo. Recarga antes de guardar.");
      }
      const next = actualizarDemo(stored,id,accion,value);
      window.localStorage.setItem(claveDemo,JSON.stringify(next));
      setData(next);
      setTexto(registro(next,id).borrador);
      setStatus(mensaje);
    } catch (e) { setStatus(e?.message || "No se pudo guardar en este navegador."); }
  }

  function cambiar(event) {
    if (sinGuardar && !window.confirm("¿Cambiar de caso sin guardar el borrador actual?")) return;
    setId(event.target.value);
    setTexto(registro(data,event.target.value).borrador);
    setStatus("");
  }

  async function preparar() {
    if (flight.current || (texto && !window.confirm("¿Reemplazar el texto del borrador por una propuesta del agente?"))) return;
    const c = new AbortController();
    flight.current = c;
    setActivo(true);
    setStatus("Preparando borrador local…");
    try {
      const result = await pedirMotor("atencion-demo", { objetivo: id }, c.signal);
      if (!c.signal.aborted) {
        setTexto(result.respuesta);
        setStatus("Borrador propuesto por Ollama. Revísalo; no se ha enviado nada.");
      }
    } catch (e) {
      if (!c.signal.aborted && e instanceof MotorNoDisponible) {
        setTexto(plantilla[id]);
        setStatus("Ollama no respondió. Cargué la plantilla local para que la revises. No se ha enviado nada.");
      } else if (!c.signal.aborted) {
        setStatus((e?.message || "No se pudo generar el borrador.") + " Puedes usar la plantilla o escribirlo tú.");
      }
    } finally {
      flight.current = null;
      if (!c.signal.aborted) setActivo(false);
    }
  }

  return <section id="atencion-pruebas" className="space-y-4 rounded-2xl border border-border bg-card p-4" aria-labelledby="atencion-titulo">
    <div>
      <h2 id="atencion-titulo" className="text-xl font-semibold">Bandeja de atención · Modo prueba</h2>
      <p className="text-sm text-muted-foreground">WhatsApp e Instagram simulados para Salón Demo. No se conectan cuentas, no se envían mensajes ni se toca Google Calendar.</p>
    </div>
    {caso && <>
      <label htmlFor="atencion-caso" className="block text-sm font-medium">Consulta ficticia</label>
      <select id="atencion-caso" className="block w-full rounded-lg border border-input bg-background p-2 text-sm"
        disabled={activo} value={id} onChange={cambiar}>
        {casosAtencion.map(c=><option key={c.id} value={c.id}>{c.canal} · {c.nombre}</option>)}
      </select>
      <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
        <p><strong>{ejemplo.nombre} · {ejemplo.canal} simulado</strong></p>
        <p>{ejemplo.mensaje}</p>
        {ejemplo.inicio != null && <>
          <p>Franja de la agenda ficticia: {horaDemo(ejemplo.inicio)}–{horaDemo(ejemplo.fin)}.</p>
          <p className="font-medium">{caso.cita ? "Cita confirmada en la demo" : conflicto ? "Franja ocupada en la demo" : "Solicitud pendiente de revisión"}</p>
          <button type="button" className={btn} disabled={activo || sinGuardar || caso.cita || conflicto} onClick={() => guardar("confirmar","", "Cita registrada solo en la agenda ficticia.")}>Confirmar cita en la demo</button>
        </>}
      </div>
      {caso.respuesta ? <div className="space-y-1 rounded-lg border border-border p-3">
        <h3 className="font-semibold">Respuesta simulada</h3>
        <p className="whitespace-pre-wrap break-words text-sm">{caso.respuesta}</p>
        <p className="text-xs text-muted-foreground">Guardada localmente, sin envío a WhatsApp ni Instagram.</p>
      </div> : <>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={activo} onClick={preparar}>Pedir borrador al agente</button>
          <button type="button" className={btn} disabled={activo} onClick={()=>{
            if (texto && !window.confirm("¿Reemplazar el texto del borrador por la plantilla?")) return;
            setTexto(plantilla[id]); setStatus("Plantilla de prueba cargada. Puedes editarla.");
          }}>Usar plantilla sin Ollama</button>
        </div>
        <label htmlFor="atencion-borrador" className="block text-sm font-medium">Borrador de respuesta</label>
        <textarea id="atencion-borrador" className="block w-full rounded-lg border border-input bg-background p-2 text-sm"
          rows={4} value={texto} onChange={e=>setTexto(e.target.value)} maxLength={maxRespuesta} disabled={activo} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={activo || !sinGuardar} onClick={()=>guardar("borrador",texto,"Borrador guardado en este navegador.")}>Guardar borrador</button>
          <button type="button" className={btn} disabled={activo || !texto.trim()} onClick={()=>guardar("simular",texto,"Respuesta registrada en la simulación. No se ha enviado nada.")}>Simular respuesta</button>
        </div>
      </>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={activo} onClick={()=>{
          if (!window.confirm("¿Reiniciar la demo y borrar solo sus borradores y citas ficticias?")) return;
          try {
            window.localStorage.removeItem(claveDemo); setData({registros:{}}); setTexto("");
            setStatus("Demo reiniciada. No se han tocado el CRM ni Google Calendar.");
          } catch { setStatus("No se pudo reiniciar la demo."); }
        }}>Reiniciar solo la demo</button>
        <a className="text-sm underline" href="#calendario-pruebas">Ir al panel separado de Google Calendar</a>
      </div>
    </>}
    <p className="text-sm" role="status">{status}</p>
  </section>;
}
