import { useEffect, useId, useRef, useState } from "react";
import { enlaceWeb, exportarWeb, guardarVersion, limiteVersiones, limites, nuevaWeb, plantillaPeluqueria, temas, tipos, validarWeb } from "../../lib/oficina/editor-web.js";
import { MotorNoDisponible, pedirMotor } from "./encargos.js";
import { borradorWebLocal } from "../../lib/oficina/alternativas-locales.js";

const key = "bizradar.oficina.webes.v1";
const button = "rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-40";
const control = "mt-1 block w-full rounded-lg border border-input bg-background p-2 text-sm";
const nuevo = id => ({ id, pagina: nuevaWeb(), anteriores: [] });
const inicial = () => ({ activo: "primera", proyectos: [nuevo("primera")] });
const nombre = p => p.pagina.titulo.trim() || "Página sin título";
const maxProyectos = 16;

function leer(storage) {
  const raw = storage.getItem(key);
  if (!raw) return inicial();
  const data = JSON.parse(raw);
  if (!Array.isArray(data.proyectos) || data.proyectos.length > maxProyectos || !data.proyectos.some(p => p.id === data.activo)) {
    throw new Error("No se pudieron leer las páginas guardadas.");
  }
  return { activo: data.activo, proyectos: data.proyectos.map(p => ({
    id: p.id, pagina: validarWeb(p.pagina), anteriores: p.anteriores.slice(0, limiteVersiones).map(v => validarWeb(v)),
  })) };
}

export function leerPaginaWebGuardada(storage) {
  if (!storage.getItem(key)) return null;
  const data = leer(storage);
  const pagina = data.proyectos.find(p => p.id === data.activo)?.pagina;
  if (!pagina || !(pagina.titulo.trim() || pagina.intro.trim() || pagina.secciones.some(s => s.texto.trim()))) return null;
  return pagina;
}

function Campo({ label, value, onChange, max, multiline = false, placeholder }) {
  const id = useId();
  const Tag = multiline ? "textarea" : "input";
  return <div>
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <Tag id={id} className={control} value={value} onChange={e => onChange(e.target.value)} maxLength={max}
      placeholder={placeholder} {...(multiline ? { rows: 3 } : {})} />
  </div>;
}

export default function EditorWeb({ entregaWeb }) {
  const [data, setData] = useState(null);
  const [pagina, setPagina] = useState(nuevaWeb);
  const [propuesta, setPropuesta] = useState(null);
  const [peticion, setPeticion] = useState("");
  const [modo, setModo] = useState("crear");
  const [movil, setMovil] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const llamada = useRef(null);
  const ultimaEntrega = useRef(null);
  const editor = useRef(null);

  useEffect(() => {
    try {
      const result = leer(window.localStorage);
      setData(result);
      const actual = result.proyectos.find(p => p.id === result.activo).pagina;
      setPagina(actual);
      if (actual.titulo.trim()) setModo("modificar");
    } catch { setMensaje("No se pudo leer el almacenamiento de páginas. No se ha borrado ningún borrador."); }
    return () => llamada.current?.abort();
  }, []);
  const guardado = data?.proyectos.find(p => p.id === data.activo);
  const sucio = Boolean(guardado && JSON.stringify(guardado.pagina) !== JSON.stringify(pagina));
  const bloqueado = ocupado || !data || Boolean(propuesta);

  useEffect(() => {
    if (!entregaWeb || !data || ocupado || entregaWeb === ultimaEntrega.current) return;
    ultimaEntrega.current = entregaWeb;
    if (entregaWeb.pagina) {
      setPropuesta(validarWeb(entregaWeb.pagina, { propuesta: true }));
      setMensaje("Borrador local abierto para revisión. Tu página actual no se ha cambiado.");
    } else {
      const p = entregaWeb.pieza;
      setPropuesta({ ...nuevaWeb(), titulo: p.titulo, boton: p.llamada ?? "",
        secciones: p.bloques.map(b => ({ tipo: "Texto libre", nombre: b.titulo, texto: b.texto })) });
      setMensaje("Entrega abierta para revisión. Tu página actual no se ha cambiado.");
    }
    editor.current?.scrollIntoView?.({ block: "start" });
  }, [entregaWeb, data, ocupado]);

  function persistir(next, texto) {
    try {
      const otra = leer(window.localStorage);
      if (JSON.stringify(otra) !== JSON.stringify(data)) {
        throw new Error("Otra pestaña cambió los borradores. Descarga tu versión si necesitas conservarla y recarga antes de guardar.");
      }
      window.localStorage.setItem(key, JSON.stringify(next));
      setData(next);
      setMensaje(texto);
      return true;
    } catch (e) { setMensaje(e.message || "No se pudo guardar en este navegador."); return false; }
  }

  function guardar(version, texto) {
    const next = { ...data, proyectos: data.proyectos.map(p => p.id === version.id ? version : p) };
    return persistir(next, texto);
  }
  function cambiar(id, plantilla) {
    if (bloqueado || (sucio && !window.confirm("Hay cambios sin guardar. ¿Salir de esta página sin guardarlos?"))) return;
    const meta = id ? data.proyectos.find(p => p.id === id) : { ...nuevo(crypto.randomUUID()), ...(plantilla && { pagina: plantilla }) };
    if (!meta || (!id && data.proyectos.length >= maxProyectos)) return;
    const next = { activo: meta.id, proyectos: id ? data.proyectos : [...data.proyectos, meta] };
    if (persistir(next, id ? "Página abierta." : plantilla ? "Plantilla de peluquería guardada. Añade el enlace de tu agenda para activar el botón; no se ha conectado ninguna reserva." : "Nueva página preparada.")) {
      setPagina(meta.pagina);
      setModo(id || plantilla ? "modificar" : "crear");
      setPeticion("");
    }
  }
  function campo(name, value) { setPagina(p => ({ ...p, [name]: value })); }
  function seccion(i, name, value) {
    setPagina(p => ({ ...p, secciones: p.secciones.map((s, j) => i === j
      ? { ...s, ...(name === "tipo" && s.nombre === s.tipo ? { nombre: value } : {}), [name]: value } : s) }));
  }
  function mover(i, delta) {
    setPagina(p => {
      const next = [...p.secciones];
      const j = i + delta;
      if (j < 0 || j >= next.length) return p;
      [next[i], next[j]] = [next[j], next[i]];
      return { ...p, secciones: next };
    });
  }
  async function pedir(event) {
    event.preventDefault();
    if (bloqueado || llamada.current || !peticion.trim()) return;
    const abort = new AbortController();
    llamada.current = abort;
    setOcupado(true);
    setMensaje("");
    try {
      const result = await pedirMotor("editor-web", { objetivo: peticion, base: modo === "modificar" ? { ...pagina, enlace: "" } : null }, abort.signal);
      if (!abort.signal.aborted) {
        setPropuesta({ ...validarWeb(result.pagina, { propuesta: true }), enlace: modo === "modificar" ? pagina.enlace : "" });
        setMensaje("Propuesta lista. Compara las versiones antes de aplicarla.");
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        const borrador = error instanceof MotorNoDisponible && modo === "crear" ? borradorWebLocal(`Crea una página web para este encargo: ${peticion}`) : null;
        if (borrador) {
          setPropuesta(borrador.pagina);
          setMensaje("Ollama no respondió. Preparé un borrador con la plantilla local; tu página actual no ha cambiado.");
        } else {
          setMensaje(error.message || "No se pudo generar la propuesta.");
        }
      }
    } finally {
      llamada.current = null;
      if (!abort.signal.aborted) setOcupado(false);
    }
  }
  function aplicar() {
    const conActual = guardarVersion(guardado, pagina);
    const siguiente = guardarVersion(conActual, propuesta);
    if (guardar(siguiente, "Propuesta aplicada. La versión anterior queda en el historial.")) {
      setPagina(siguiente.pagina);
      setPropuesta(null);
      setModo("modificar");
    }
  }
  function descargar() {
    const blob = new Blob([exportarWeb(pagina)], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (pagina.titulo.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) || "web-biz-radar") + ".html";
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const preview = (p, label) => <div className="min-w-0">
    <h3 className="mb-2 text-sm font-semibold">{label}</h3>
    <iframe title={label} sandbox="" srcDoc={exportarWeb(p, { vistaPrevia: true })}
      className="mx-auto block h-[28rem] w-full rounded-lg border border-border" style={{ maxWidth: movil ? 390 : undefined }} />
  </div>;

  return <section ref={editor} id="editor-web" className="space-y-4 rounded-2xl border border-border bg-card p-4" aria-labelledby="editor-web-titulo">
    <header>
      <h2 id="editor-web-titulo" className="text-xl font-semibold">Editor web · Agente Webs</h2>
      <p className="text-sm text-muted-foreground">Crea con Ollama o edita a mano. Los borradores se guardan en este navegador. Nada se publica.</p>
    </header>
    {data && <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Páginas guardadas
          <select className={control} value={data.activo} disabled={bloqueado} onChange={e => cambiar(e.target.value)}>
            {data.proyectos.map(p => <option key={p.id} value={p.id}>{nombre(p)}</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={bloqueado || data.proyectos.length >= maxProyectos} onClick={() => cambiar(null)}>Nueva página</button>
        <button type="button" className={button} disabled={bloqueado || data.proyectos.length >= maxProyectos} onClick={() => cambiar(null, plantillaPeluqueria())}>Plantilla de peluquería (sin Ollama)</button>
        <button type="button" className={button} disabled={bloqueado || !sucio} onClick={() => guardar(guardarVersion(guardado, pagina), "Página guardada.")}>Guardar cambios</button>
        <button type="button" className={button} disabled={!pagina.titulo.trim()} onClick={descargar}>Descargar HTML actual</button>
        {sucio && <small className="text-muted-foreground">Cambios manuales sin guardar</small>}
      </div>
      <form className="space-y-2 rounded-lg border border-border p-3" onSubmit={pedir}>
        <fieldset className="space-y-2" disabled={bloqueado}>
          <label className="block text-sm">Qué quieres que haga el agente
            <select className={control} value={modo} onChange={e => setModo(e.target.value)}>
              <option value="crear">Crear una página desde cero</option><option value="modificar">Modificar la página actual</option>
            </select>
          </label>
          <Campo label="Instrucciones para Webs" value={peticion} onChange={setPeticion} max={2500} multiline
            placeholder="Ejemplo: haz la página más moderna y añade manicura sin inventar el precio." />
          <button type="submit" className={button} disabled={!peticion.trim()}>{modo === "crear" ? "Pedir una página" : "Pedir cambios"}</button>
        </fieldset>
      </form>
      {propuesta && <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={aplicar}>Aplicar propuesta</button>
        <button type="button" className={button} onClick={() => { setPropuesta(null); setMensaje("Propuesta descartada. La página actual no ha cambiado."); }}>Descartar propuesta</button>
      </div>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={movil} onChange={e => setMovil(e.target.checked)} /> Vista móvil</label>
      {propuesta ? <div className="grid gap-3 lg:grid-cols-2">{preview(pagina, "Página actual")}{preview(propuesta, "Propuesta de Webs")}</div> :
        <div className="grid gap-4 xl:grid-cols-2">
          <fieldset className="min-w-0 space-y-3" disabled={bloqueado}>
            <legend className="font-semibold">Edición manual</legend>
            <Campo label="Título" value={pagina.titulo} onChange={v => campo("titulo", v)} max={limites.titulo} />
            <Campo label="Presentación" value={pagina.intro} onChange={v => campo("intro", v)} max={limites.intro} multiline />
            <label className="block text-sm">Estilo
              <select className={control} value={pagina.tema} onChange={e => campo("tema", e.target.value)}>
                {Object.entries(temas).map(([id,t]) => <option key={id} value={id}>{t.nombre}</option>)}
              </select>
            </label>
            <Campo label="Texto del botón" value={pagina.boton} onChange={v => campo("boton", v)} max={limites.boton} />
            <Campo label="Enlace del botón (HTTPS, opcional)" value={pagina.enlace} onChange={v => campo("enlace", v)} max={limites.enlace} />
            {pagina.enlace && !enlaceWeb(pagina.enlace) && <small role="status">El enlace no es válido y no se incluirá.</small>}
            <ol className="space-y-2">
              {pagina.secciones.map((s, i) => <li key={i} className="space-y-2 rounded-lg border border-border p-3">
                <label className="block text-sm">Tipo de sección {i + 1}
                  <select className={control} value={s.tipo} onChange={e => seccion(i, "tipo", e.target.value)}>
                    {tipos.map(t => <option key={t}>{t}</option>)}
                  </select>
                </label>
                <Campo label="Encabezado" value={s.nombre} onChange={v => seccion(i, "nombre", v)} max={limites.nombre} />
                <Campo label="Contenido" value={s.texto} onChange={v => seccion(i, "texto", v)} max={limites.texto} multiline />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} aria-label={"Subir sección " + (i + 1)} disabled={i === 0} onClick={() => mover(i, -1)}>Subir</button>
                  <button type="button" className={button} aria-label={"Bajar sección " + (i + 1)} disabled={i + 1 === pagina.secciones.length} onClick={() => mover(i, 1)}>Bajar</button>
                  <button type="button" className={button} onClick={() => campo("secciones", pagina.secciones.filter((_, n) => n !== i))}>Quitar sección</button>
                </div>
              </li>)}
            </ol>
            <button type="button" className={button} disabled={pagina.secciones.length >= limites.secciones}
              onClick={() => campo("secciones", [...pagina.secciones, { tipo: "Texto libre", nombre: "", texto: "" }])}>Añadir sección</button>
          </fieldset>
          {preview(pagina, "Vista previa de la página")}
        </div>}
      {guardado?.anteriores.length > 0 && <details>
        <summary className="cursor-pointer font-semibold">Versiones anteriores ({guardado.anteriores.length})</summary>
        <ol className="mt-2 space-y-2">{guardado.anteriores.map((v, i) => <li key={i}>
          <button type="button" className={button} disabled={bloqueado} onClick={() => {
            if (sucio && !window.confirm("¿Previsualizar esta versión en vez de tus cambios sin guardar?")) return;
            setPropuesta(v);
            setMensaje("Versión anterior abierta para revisión.");
          }}>{i + 1}. {v.titulo || "Página sin título"}</button>
        </li>)}</ol>
      </details>}
    </>}
    <p role="status" className="text-sm">{ocupado ? "El agente Webs está preparando la propuesta…" : mensaje}</p>
  </section>;
}
