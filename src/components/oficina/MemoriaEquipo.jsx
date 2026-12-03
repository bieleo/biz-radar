import { useEffect, useRef, useState } from "react";
import { crearCuaderno, equipo, guardarNota, maxNota, quitarNota } from "../../lib/oficina/memoria-equipo.js";

const btn = "rounded-lg border border-border px-3 py-1.5 text-sm disabled:opacity-40";
const input = "mt-1 block w-full rounded-md border border-input bg-background p-2 text-sm";

export default function MemoriaEquipo({ memoria, actualizar, aprendizaje }) {
  const [cuaderno,setCuaderno] = useState(equipo);
  const [nombre,setNombre] = useState("");
  const [nota,setNota] = useState("");
  const [origen,setOrigen] = useState("");
  const [editando,setEditando] = useState("");
  const [destinoFijo,setDestinoFijo] = useState(false);
  const [mensaje,setMensaje] = useState("");
  const vista = useRef(null);
  const anterior = useRef(null);
  const elegido = memoria?.cuadernos.find(c=>c.id === cuaderno);

  useEffect(() => {
    if (!aprendizaje || aprendizaje === anterior.current || !memoria) return;
    anterior.current = aprendizaje;
    const ambito = memoria.cuadernos.some(c=>c.id===aprendizaje.cuaderno) ? aprendizaje.cuaderno : "";
    setCuaderno(ambito);
    setDestinoFijo(Boolean(ambito));
    setNota(aprendizaje.texto);
    setOrigen(aprendizaje.origen);
    setEditando("");
    setMensaje("Borrador de aprendizaje. Reescribe lo útil, elige el cuaderno y apruébalo antes de reutilizarlo.");
    vista.current?.scrollIntoView?.({block:"start"});
  }, [aprendizaje,memoria]);

  function limpiar() { setNota(""); setOrigen(""); setEditando(""); setDestinoFijo(false); }
  function crear(event) {
    event.preventDefault();
    try {
      const id = crypto.randomUUID();
      actualizar(actual => crearCuaderno(actual,id,nombre));
      setNombre("");
      if (!destinoFijo) setCuaderno(id);
      setMensaje("Cuaderno creado. Puedes elegirlo al enviar un encargo.");
    } catch (e) { setMensaje(e.message); }
  }
  function aprobar(event) {
    event.preventDefault();
    if (!elegido) return;
    try {
      actualizar(actual => guardarNota(actual,cuaderno,{
        id:editando || crypto.randomUUID(),texto:nota,origen:origen || "Añadida por el usuario",fecha:Date.now(),
      }));
      limpiar();
      setMensaje("Nota aprobada. Los próximos encargos de este cuaderno podrán reutilizarla.");
    } catch (e) { setMensaje(e.message); }
  }

  return <section ref={vista} id="memoria-oficina" className="space-y-3 rounded-xl border border-border bg-card p-4" aria-labelledby="memoria-titulo">
    <h2 id="memoria-titulo" className="text-xl font-semibold">Memoria compartida</h2>
    <p className="text-sm text-muted-foreground">Se guarda en este navegador. Solo se reutilizan notas que apruebes. No guardes contraseñas ni datos personales de clientes. En el cuaderno general, añade solo aprendizajes sin datos de ningún negocio.</p>
    {memoria && <>
      <form className="flex flex-wrap items-end gap-2" onSubmit={crear}>
        <div>
          <label htmlFor="memoria-nuevo" className="block text-sm">Nombre del nuevo cuaderno</label>
          <input id="memoria-nuevo" className={input} value={nombre} maxLength={80}
            placeholder="Ejemplo: Peluquería de prueba" onChange={e=>setNombre(e.target.value)} />
        </div>
        <button type="submit" className={btn} disabled={!nombre.trim()}>Crear cuaderno de negocio</button>
      </form>
      <form className="space-y-2" onSubmit={aprobar}>
        <label htmlFor="memoria-cuaderno" className="block text-sm">Cuaderno para ver o guardar notas</label>
        <select id="memoria-cuaderno" className={input} value={cuaderno} disabled={destinoFijo}
          onChange={e=>{
            setCuaderno(e.target.value);
            if (editando) limpiar();
          }}>
          <option value="">Elige un cuaderno</option>
          {memoria.cuadernos.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        {destinoFijo && <p className="text-xs text-muted-foreground">La entrega pertenece a este cuaderno. No se puede mover automáticamente a otro.</p>}
        <label htmlFor="memoria-nota" className="block text-sm">{editando ? "Corregir nota" : "Qué deben recordar los agentes"}</label>
        <textarea id="memoria-nota" rows={3} className={input} value={nota} maxLength={maxNota}
          placeholder="Ejemplo: en este negocio, confirma una cita solo después de comprobar el hueco y recibir el visto bueno."
          onChange={e=>setNota(e.target.value)} />
        {origen && <p className="text-xs text-muted-foreground">Origen: {origen}</p>}
        <button type="submit" className={btn} disabled={!nota.trim() || !elegido}>{editando ? "Aprobar corrección" : "Aprobar y guardar nota"}</button>
        {(nota || origen || editando) && <button type="button" className={btn+" ml-2"} onClick={limpiar}>Descartar borrador de nota</button>}
      </form>
      {elegido && <div>
        <h3 className="font-semibold">Notas aprobadas en {elegido.nombre}</h3>
        {elegido.notas.length ? <ul className="mt-2 space-y-2">
          {elegido.notas.map(n=><li key={n.id} className="space-y-1 break-words rounded-lg border border-border p-3">
            <p className="whitespace-pre-wrap text-sm">{n.texto}</p>
            <p className="text-xs text-muted-foreground">{n.origen}</p>
            <button type="button" className={btn} onClick={()=>{
              setNota(n.texto); setOrigen(n.origen); setEditando(n.id); setDestinoFijo(true); setMensaje("Edita la nota y aprueba la corrección.");
            }}>Corregir nota</button>
            <button type="button" className={btn+" ml-2"} onClick={()=>{
              if (!window.confirm("¿Quitar esta nota de la memoria de futuros encargos?")) return;
              try {
                actualizar(actual=>quitarNota(actual,cuaderno,n.id));
                if (editando===n.id) limpiar();
                setMensaje("Nota retirada. No se borra el historial de encargos anteriores.");
              } catch (e) { setMensaje(e.message); }
            }}>Quitar nota</button>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">Aún no hay notas aprobadas.</p>}
      </div>}
    </>}
    <p role="status" className="text-sm">{mensaje || (!memoria ? "Memoria local no disponible." : "")}</p>
  </section>;
}
