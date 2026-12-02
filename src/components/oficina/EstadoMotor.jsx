import { useEffect, useState } from "react";

export default function EstadoMotor() {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState(null);
  useEffect(() => {
    const control = new AbortController();
    async function comprobar() {
      try {
        const respuesta = await fetch("/api/oficina/estado", { signal: control.signal, cache: "no-store" });
        if (!respuesta.headers.get("content-type")?.includes("application/json")) {
          throw new Error("Cierra Biz Radar y vuelve a abrirlo desde el acceso local actualizado.");
        }
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.modelo) throw new Error(datos.error || "Comprueba la conexión local con Ollama.");
        setEstado({ modelo: datos.modelo });
      } catch (error) {
        if (!control.signal.aborted) setEstado({ error: error.message });
      }
    }
    comprobar();
    return () => control.abort();
  }, [intento]);
  return <section aria-label="Conexión con Ollama" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
    <p role="status">{!estado ? "Comprobando Ollama…" : estado.error ? <><strong>Motor local pendiente.</strong> {estado.error}</> :
      <><strong>Ollama conectado.</strong> Modelo disponible: {estado.modelo}</>}</p>
    <button type="button" disabled={!estado} className="rounded-lg border border-border px-3 py-1.5 font-medium disabled:opacity-50"
      onClick={() => { setEstado(null); setIntento(valor => valor + 1); }}>Comprobar conexión</button>
  </section>;
}
