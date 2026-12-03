import { useState } from "react";

const zona = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid",
});

export default function CalendarioPruebas() {
  const [fecha, setFecha] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [verificado, setVerificado] = useState(false);
  const fechaLocal = new Date(fecha);
  const valido = Number.isFinite(fechaLocal.getTime()) && +fechaLocal > Date.now();

  async function consultar(crear) {
    if (ocupado || (crear && (!valido || !verificado))) return;
    if (crear && !window.confirm("¿Crear una cita ficticia de 30 minutos el " + zona.format(fechaLocal) + " (hora de Barcelona), sin invitados?")) return;
    setOcupado(true);
    setMensaje("");
    try {
      const response = await fetch("/api/oficina/calendario/" + (crear ? "prueba" : "estado"), crear ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inicio: fechaLocal.toISOString() }),
      } : {});
      const data = await response.json();
      if (!response.ok) {
        if (!crear || response.status === 403 || response.status === 503) setVerificado(false);
        throw new Error(data.error);
      }
      if (!crear) {
        setVerificado(true);
        setMensaje("Google confirmó el acceso de lectura a «" + data.calendario + "». Para verificar la escritura, crea una cita ficticia.");
      } else {
        setMensaje(data.estado === "ya_existia"
          ? "La cita de prueba ya existía. No se creó otra."
          : "Google confirmó la creación de la cita ficticia. Comprueba que aparece una sola vez en la agenda de prueba.");
      }
    } catch (error) {
      setMensaje(error instanceof SyntaxError ? "No se pudo leer la respuesta de Biz Radar local." : error.message);
    } finally { setOcupado(false); }
  }

  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4" aria-labelledby="calendario-pruebas">
    <h2 id="calendario-pruebas" className="text-lg font-semibold">Google Calendar de pruebas</h2>
    <p className="text-sm text-muted-foreground">Solo para «Biz Radar · Pruebas». No usa la agenda personal ni envía invitaciones. Los agentes no pueden crear citas desde el chat.</p>
    <button className="rounded border border-border px-3 py-2 text-sm" disabled={ocupado} type="button" onClick={() => consultar(false)}>Comprobar acceso</button>
    <div className="flex flex-wrap items-end gap-3">
      <label className="block text-sm" htmlFor="cita-ficticia">Fecha y hora según tu dispositivo
        <input id="cita-ficticia" className="block rounded border border-input bg-background p-2" value={fecha} type="datetime-local"
          disabled={ocupado || !verificado} onChange={event => setFecha(event.target.value)} />
      </label>
      <button className="rounded border border-border px-3 py-2 text-sm disabled:opacity-50" disabled={ocupado || !verificado || !valido}
        type="button" onClick={() => consultar(true)}>Crear cita ficticia</button>
    </div>
    {valido && <p className="text-sm">Hora en Barcelona: {zona.format(fechaLocal)}. Duración: 30 minutos.</p>}
    <p className="text-sm" role="status">{ocupado ? "Comprobando con Google…" : mensaje}</p>
  </section>;
}
