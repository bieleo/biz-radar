import { useState } from "react";
import { camposPreferencias, cargarFicha, guardarFicha } from "../../lib/oficina/preferencias";
import "./sala.css";

const zonas = [
  { nombre: "Coordinación", color: "turquesa", puestos: ["coordinador", "legal", "calidad"] },
  { nombre: "Comercial y campañas", color: "ambar", puestos: ["comercial", "publicidad", "analista"] },
  { nombre: "Estudio creativo", color: "coral", puestos: ["video", "imagenes", "webs"] },
  { nombre: "Desarrollo y datos", color: "azul", puestos: ["buscador", "crm", "interfaz", "plataforma", "automatizaciones"] },
];

function Avatar({ tono }) {
  return <span aria-hidden="true" className={`br-avatar br-tono-${tono}`}><i /><b /></span>;
}

function Preferencias({ agente }) {
  const [abierto, setAbierto] = useState(false);
  const [valores, setValores] = useState({});
  const [mensaje, setMensaje] = useState("");

  function alternar() {
    if (!abierto) {
      try {
        setValores(cargarFicha(agente.id));
        setMensaje("");
      } catch {
        setValores({});
        setMensaje("No se pudieron leer las preferencias guardadas en este navegador.");
      }
    }
    setAbierto(!abierto);
  }

  function guardar(restablecer) {
    try {
      setValores(guardarFicha(agente.id, restablecer ? {} : valores));
      setMensaje(restablecer ? "Preferencias restablecidas." : "Preferencias guardadas para las próximas tareas.");
    } catch {
      setMensaje("No se pudo actualizar esta ficha. Comprueba el almacenamiento del navegador.");
    }
  }

  return (
    <div className="br-preferencias">
      <button type="button" aria-expanded={abierto} onClick={alternar}>
        {abierto ? "Cerrar edición" : "Personalizar ficha"}
      </button>
      {abierto && (
        <form onSubmit={(evento) => { evento.preventDefault(); guardar(false); }}>
          {camposPreferencias.map(({ clave, etiqueta, maximo }) => (
            <label key={clave}>
              {etiqueta}
              <textarea rows={2} maxLength={maximo} value={valores[clave] || ""}
                onChange={(evento) => {
                  setValores({ ...valores, [clave]: evento.target.value });
                  setMensaje("");
                }} />
            </label>
          ))}
          <div className="br-acciones-ficha">
            <button type="submit">Guardar</button>
            <button type="button" onClick={() => guardar(true)}>Restablecer</button>
          </div>
          {mensaje && <p role="status">{mensaje}</p>}
        </form>
      )}
    </div>
  );
}

function salasDelEquipo(agentes) {
  const asignados = new Set(zonas.flatMap((zona) => zona.puestos));
  const otras = agentes.filter((agente) => !asignados.has(agente.id));
  return otras.length
    ? [...zonas, { nombre: "Otros especialistas", color: "turquesa", puestos: otras.map((agente) => agente.id) }]
    : zonas;
}

export default function Sala({ agentes = [], onSeleccion, ocupados = [] }) {
  const activos = new Set(ocupados);
  if (!agentes.length) return <p>No hay agentes configurados.</p>;

  return (
    <section aria-label="Puestos del equipo" className="br-plano">
      {salasDelEquipo(agentes).map((zona) => {
        const miembros = zona.puestos.map((id) => agentes.find((agente) => agente.id === id)).filter(Boolean);
        if (!miembros.length) return null;
        return (
          <section className={`br-zona br-tono-${zona.color}`} key={zona.nombre} aria-label={zona.nombre}>
            <h2>{zona.nombre}</h2>
            <div className="br-mesas">
              {miembros.map((agente) => (
                <button className="br-puesto" key={agente.id} id={`puesto-${agente.id}`}
                  type="button" onClick={() => onSeleccion(agente.id)}>
                  <Avatar tono={zona.color} />
                  <span>{agente.nombre}</span>
                  {activos.has(agente.id) && <small>En tarea</small>}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

export function FichaAgente({ agente, ocupado, tituloRef }) {
  const tono = zonas.find((zona) => zona.puestos.includes(agente.id))?.color ?? "turquesa";
  return (
    <section className="br-ficha" aria-labelledby="oficina-agente-titulo">
      <div className="br-identidad">
        <Avatar tono={tono} />
        <div>
          <h2 ref={tituloRef} tabIndex={-1} id="oficina-agente-titulo">{agente.nombre}</h2>
          <span className="br-estado">{ocupado ? "En tarea" : "Sin tarea en curso"}</span>
        </div>
      </div>
      <p className="mt-2">{agente.descripcion}</p>
      {agente.instrucciones && <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-semibold">Instrucciones de trabajo</summary>
        <p className="mt-2">{agente.instrucciones}</p>
      </details>}
      {agente.id !== "coordinador" && <Preferencias agente={agente} />}
    </section>
  );
}
