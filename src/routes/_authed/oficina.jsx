import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import Sala, { FichaAgente } from "@/components/oficina/Sala";
import EstadoFuentes from "@/components/oficina/EstadoFuentes.jsx";
import EstadoMotor from "@/components/oficina/EstadoMotor";
import CalendarioPruebas from "@/components/oficina/CalendarioPruebas.jsx";
import Encargos from "@/components/oficina/Encargos.jsx";
import EditorWeb from "@/components/oficina/EditorWeb.jsx";
import ImagenesWeb from "@/components/oficina/ImagenesWeb.jsx";
import Herramientas from "@/components/oficina/Herramientas.jsx";
import BandejaPruebas from "@/components/oficina/BandejaPruebas.jsx";
import { LOCAL_MODE } from "@/lib/local/mode";
import { leerPerfil } from "@/lib/oficina/perfil";

export const Route = createFileRoute("/_authed/oficina")({
  beforeLoad: () => { if (!LOCAL_MODE) throw notFound(); },
  head: () => ({ meta: [{ title: "Oficina de agentes · Biz Radar" }] }),
  component: Oficina,
});

const perfiles = import.meta.glob("/.codex/agents/*.toml", {
  eager: true, query: "?raw", import: "default",
});
const agentes = [{
  id: "coordinador",
  nombre: "Coordinador",
  descripcion: "Recibe tu objetivo y decide qué especialistas deben intervenir.",
  instrucciones: "Divide el encargo en tareas, comparte el contexto entre especialistas y reúne las entregas en el historial.",
}, ...Object.values(perfiles).map(leerPerfil)];

const boton = "rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-accent";
const atajos = {
  "#editor-web": "webs",
  "#atencion-pruebas": "automatizaciones",
};

function Oficina() {
  const [seleccion, seleccionar] = useState(null);
  const [visitados, setVisitados] = useState(() => new Set());
  const [ocupados, actualizarOcupados] = useState([]);
  const [entregaWeb, setEntregaWeb] = useState(null);
  const titulo = useRef(null);
  const enfocar = useRef(null);
  const agente = agentes.find(a => a.id === seleccion);

  const abrir = useCallback((id, foco = "ficha") => {
    enfocar.current = foco;
    seleccionar(id);
    if (id !== "coordinador") setVisitados(prev => prev.has(id) ? prev : new Set([...prev, id]));
  }, []);

  function volver() {
    enfocar.current = `puesto-${seleccion}`;
    seleccionar(null);
    if (Object.hasOwn(atajos, window.location.hash)) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  }

  function abrirWeb(entrega = null) {
    if (!entrega && seleccion === "webs") {
      document.getElementById("editor-web")?.scrollIntoView?.({ block: "start" });
      return;
    }
    if (entrega) setEntregaWeb(entrega);
    abrir("webs", entrega ? "propuesta" : "editor-web");
  }

  useEffect(() => {
    function abrirAtajo() {
      const ancla = window.location.hash;
      if (Object.hasOwn(atajos, ancla)) abrir(atajos[ancla], ancla.slice(1));
    }
    abrirAtajo();
    window.addEventListener("hashchange", abrirAtajo);
    return () => window.removeEventListener("hashchange", abrirAtajo);
  }, [abrir]);

  useEffect(() => {
    const destino = enfocar.current;
    enfocar.current = null;
    if (!destino) return;
    if (destino === "ficha") {
      titulo.current?.focus();
      return;
    }
    if (destino === "propuesta") {
      titulo.current?.focus({ preventScroll: true });
      return; // El editor desplaza a la propuesta.
    }
    const element = document.getElementById(destino);
    const contenedor = element?.closest("details");
    if (contenedor) contenedor.open = true;
    if (element && (destino === "oficina-objetivo" || destino.startsWith("puesto-"))) {
      element.focus();
    } else {
      (element ?? titulo.current)?.scrollIntoView?.({ block: "start" });
    }
  });

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Oficina de agentes</h1>
        {agente
          ? <button className={boton} type="button" onClick={volver}>← Todos los agentes</button>
          : <button className={boton} type="button" onClick={() => abrir("coordinador", "oficina-objetivo")}>Escribir al coordinador</button>}
      </header>
      {!agente ? <>
        <p className="text-sm text-muted-foreground">Elige un agente para abrir su ficha, herramientas y ajustes.</p>
        <Sala agentes={agentes} onSeleccion={abrir} ocupados={ocupados} />
      </> : <FichaAgente key={agente.id} agente={agente} ocupado={ocupados.includes(agente.id)} tituloRef={titulo} />}

      {/* Mantén montados los espacios ya abiertos: volver a la lista no cancela ni borra trabajo en curso. */}
      <div hidden={seleccion !== "coordinador"}>
        <Encargos agentes={agentes} onOcupados={actualizarOcupados}
          onEditarWeb={(pieza, objetivo, visual) => abrirWeb({ pieza, objetivo, visual })}
          onAbrirBorradorLocal={pagina => abrirWeb({ pagina })} />
      </div>
      {agentes.filter(a => a.id !== "coordinador" && visitados.has(a.id)).map(a =>
        <div key={a.id} hidden={seleccion !== a.id} className="space-y-4">
          {a.id === "webs" && <EditorWeb entregaWeb={entregaWeb} />}
          {a.id === "imagenes" && <ImagenesWeb />}
          {a.id === "automatizaciones" && <details className="rounded-2xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Pruebas de atención y citas</summary>
            <div className="mt-4 space-y-4"><BandejaPruebas /><CalendarioPruebas /></div>
          </details>}
          {a.id === "plataforma" && <details className="rounded-2xl border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">Estado de Ollama y las fuentes de internet</summary>
            <div className="mt-4 space-y-4"><EstadoMotor /><EstadoFuentes /></div>
          </details>}
          <Herramientas agente={a} onAbrirEditor={() => abrirWeb()} onEditarWeb={pieza => abrirWeb({ pieza })} />
        </div>)}
    </div>
  );
}
