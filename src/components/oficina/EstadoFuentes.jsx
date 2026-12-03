import { useEffect, useRef, useState } from "react";

const etiquetas = { ok: "Responde", error: "No verificada", sin_configurar: "Sin configurar" };
export default function EstadoFuentes() {
  const [datos, setDatos] = useState(null);
  const [activo, setActivo] = useState(false);
  const llamada = useRef(null);
  useEffect(() => () => llamada.current?.abort(), []);
  async function comprobar() {
    if (llamada.current) return;
    const c = new AbortController();
    llamada.current = c;
    setActivo(true);
    try {
      const r = await fetch("/api/oficina/estado-fuentes", { signal: c.signal, cache: "no-store" });
      const dato = await r.json();
      if (!r.ok || !Array.isArray(dato.resultados)) throw new Error(dato.error || "No se pudo consultar el estado de las fuentes.");
      if (!c.signal.aborted) setDatos(dato);
    } catch (e) {
      if (!c.signal.aborted) setDatos({ error: e.message });
    } finally {
      llamada.current = null;
      if (!c.signal.aborted) setActivo(false);
    }
  }
  return <section aria-labelledby="oficina-estado-fuentes" className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm">
    <h2 id="oficina-estado-fuentes" className="font-semibold">Estado de las fuentes</h2>
    <p>Comprueba el buscador y las fuentes de Biz Radar con una consulta pública de prueba, sin usar datos de tus encargos.</p>
    <button type="button" className="rounded-lg border border-border px-3 py-1.5 font-medium disabled:opacity-50" onClick={comprobar} disabled={activo}>
      {activo ? "Comprobando…" : "Comprobar fuentes"}
    </button>
    <div role="status">
      {datos?.error ? <p>{datos.error}</p> : datos?.resultados && <>
        <p>Comprobado a las {new Date(datos.comprobado).toLocaleTimeString("es-ES")}.</p>
        <ul className="mt-1 space-y-1">
          {datos.resultados.map(f => <li key={f.nombre}><strong>{f.nombre} · {etiquetas[f.estado] ?? "No verificada"}</strong>. {f.detalle}</li>)}
        </ul>
      </>}
    </div>
  </section>;
}
