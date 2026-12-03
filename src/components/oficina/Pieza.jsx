import { useEffect, useRef, useState } from "react";
import { cartelPNG, formatoWebM, leerPieza, paginaHTML, videoWebM } from "./piezas";

const formatos = { imagenes: ["cartel PNG", "png"], video: ["vídeo WebM sin audio", "webm"], webs: ["página HTML", "html"] };

export default function Pieza({ agente, entrega, onEditarWeb }) {
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState("");
  const pendiente = useRef(null);
  useEffect(() => () => pendiente.current?.abort(), []);
  const formato = formatos[agente];
  const pieza = formato && leerPieza(entrega);
  if (!pieza) return null;
  if (agente === "video" && !formatoWebM()) return <small>Este navegador no admite la exportación WebM.</small>;

  async function descargar() {
    if (pendiente.current) return;
    const control = new AbortController();
    pendiente.current = control;
    setProcesando(true);
    setError("");
    try {
      let blob;
      if (agente === "imagenes") blob = await cartelPNG(pieza);
      else if (agente === "video") blob = await videoWebM(pieza, control.signal);
      else blob = new Blob([paginaHTML(pieza)], { type: "text/html;charset=utf-8" });
      if (control.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = (pieza.titulo.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) || "pieza") + "." + formato[1];
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      if (!control.signal.aborted) setError(e.message || "No se pudo exportar la pieza.");
    } finally {
      pendiente.current = null;
      if (!control.signal.aborted) setProcesando(false);
    }
  }
  return <div>
    <button className="rounded-md border px-3 py-1.5 text-sm font-medium" type="button" onClick={descargar} disabled={procesando}>
      {procesando ? "Preparando archivo…" : "Descargar " + formato[0]}
    </button>
    {agente === "webs" && onEditarWeb && <button className="ml-2 rounded-md border px-3 py-1.5 text-sm font-medium" type="button" onClick={() => onEditarWeb(pieza)}>Abrir en el editor web</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
