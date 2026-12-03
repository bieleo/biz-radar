import { useState } from "react";
import { recorteImagen } from "../../lib/oficina/herramientas.js";

export default function RecorteLocal({ formato }) {
  const [file,setFile] = useState(null);
  const [working,setWorking] = useState(false);
  const [status,setStatus] = useState("");
  async function descargar() {
    if (!file || working) return;
    if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024) {
      setStatus("Elige un PNG, JPG o WebP de hasta 15 MB.");
      return;
    }
    setWorking(true);
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 25_000_000) throw new Error("La imagen supera los 25 megapíxeles.");
      const { ancho, alto } = recorteImagen(bitmap.width, bitmap.height, formato);
      const canvas = document.createElement("canvas");
      canvas.width = ancho;
      canvas.height = alto;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("El navegador no pudo preparar el recorte.");
      ctx.drawImage(bitmap, Math.floor((bitmap.width-ancho)/2), Math.floor((bitmap.height-alto)/2), ancho, alto, 0, 0, ancho, alto);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("El navegador no pudo exportar la imagen.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "recorte-" + formato.replace(":","x") + ".png";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      setStatus("Recorte de " + ancho + " × " + alto + " px preparado. El original no ha cambiado.");
    } catch (e) { setStatus(e?.message || "No se pudo leer la imagen."); }
    finally { bitmap?.close(); setWorking(false); }
  }
  return <div className="space-y-2 rounded-lg border border-border p-3">
    <label htmlFor="herramienta-imagen" className="block text-sm font-medium">Recortar una foto de este PC al formato elegido</label>
    <input id="herramienta-imagen" type="file" accept="image/png,image/jpeg,image/webp" disabled={working}
      onChange={e => { setFile(e.target.files?.[0] ?? null); setStatus(""); }} />
    <button type="button" className="block rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40"
      disabled={!file || working} onClick={descargar}>{working ? "Preparando recorte…" : "Recortar y descargar PNG"}</button>
    <p role="status" className="text-sm">{status}</p>
  </div>;
}
