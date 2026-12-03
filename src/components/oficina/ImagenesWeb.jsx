import { useEffect, useRef, useState } from "react";
import { estadoImagenes, generarImagenWeb } from "../../lib/oficina/imagenes-web.js";
import { fuenteFoto } from "../../lib/oficina/web-media.js";

const boton = "rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-40";
export default function ImagenesWeb() {
  const [descripcion, setDescripcion] = useState("");
  const [formato, setFormato] = useState("portada");
  const [estado, setEstado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [foto, setFoto] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const llamada = useRef(null);
  useEffect(() => () => llamada.current?.abort(), []);
  async function hacer(generar) {
    if (llamada.current) return;
    const controller = new AbortController();
    llamada.current = controller;
    setOcupado(true);
    setMensaje(generar ? "Generando la imagen en este PC…" : "Comprobando ComfyUI…");
    try {
      const actual = await estadoImagenes(controller.signal);
      if (controller.signal.aborted) return;
      setEstado(actual);
      if (!generar || !actual.disponible) {
        setMensaje(actual.mensaje);
        return;
      }
      const resultado = await generarImagenWeb({ descripcion, formato }, controller.signal);
      if (controller.signal.aborted) return;
      setFoto(resultado);
      setMensaje("Imagen lista. Descárgala para usarla en una web o en otro diseño.");
    } catch (e) {
      if (!controller.signal.aborted) setMensaje(e.message || "No se pudo generar la imagen.");
    } finally {
      llamada.current = null;
      if (!controller.signal.aborted) setOcupado(false);
    }
  }
  return <section className="space-y-3 rounded-xl border border-border p-4" aria-labelledby="generador-imagenes-titulo">
    <h3 id="generador-imagenes-titulo" className="text-lg font-semibold">Generador de imágenes</h3>
    <p className="text-sm text-muted-foreground">Crea ilustraciones en este PC con ComfyUI. En los encargos de webs primero se prueban fotos reutilizables; si faltan, se generan con este motor. No son fotos reales del negocio.</p>
    <button className={boton} type="button" disabled={ocupado} onClick={() => hacer(false)}>Comprobar motor de imágenes</button>
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); void hacer(true); }}>
      <label className="block text-sm">Describe el negocio y la imagen
        <textarea className="mt-1 block w-full rounded-lg border border-input bg-background p-2" rows={3}
          value={descripcion} maxLength={900} disabled={ocupado} onChange={e => setDescripcion(e.target.value)}
          placeholder="Ejemplo: portada para una peluquería, madera clara, luz natural, ambiente acogedor." />
      </label>
      <label className="block text-sm">Uso
        <select className="ml-2 rounded-lg border border-input bg-background p-2" value={formato}
          disabled={ocupado} onChange={e => setFormato(e.target.value)}>
          <option value="portada">Portada</option><option value="galeria">Galería</option>
        </select>
      </label>
      <button className={boton} disabled={ocupado || !descripcion.trim() || estado?.disponible === false}>Generar imagen</button>
    </form>
    <p role="status" className="text-sm">{mensaje}</p>
    {foto && <div className="space-y-2">
      <img className="max-h-80 max-w-full rounded-lg" src={fuenteFoto(foto)} alt={foto.alt} />
      <a className={boton + " inline-block"} href={fuenteFoto(foto)} download="imagen-biz-radar.webp">Descargar imagen</a>
    </div>}
  </section>;
}

