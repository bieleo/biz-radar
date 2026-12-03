import { useState } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import Sala from "@/components/oficina/Sala";
import EstadoFuentes from "@/components/oficina/EstadoFuentes.jsx";
import EstadoMotor from "@/components/oficina/EstadoMotor";
import CalendarioPruebas from "@/components/oficina/CalendarioPruebas.jsx";
import Encargos from "@/components/oficina/Encargos.jsx";
import EditorWeb from "@/components/oficina/EditorWeb.jsx";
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

function Oficina() {
  const [seleccion, seleccionar] = useState("coordinador");
  const [ocupados, actualizarOcupados] = useState([]);
  const [entregaWeb, setEntregaWeb] = useState(null);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Oficina de agentes</h1>
        <button className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-accent"
          onClick={() => document.getElementById("oficina-objetivo")?.focus()}>
          Escribir al coordinador
        </button>
      </header>
      <nav className="flex flex-wrap gap-4 text-sm font-medium" aria-label="Herramientas de la Oficina">
        <a className="underline" href="#editor-web">Abrir el editor web</a>
        <a className="underline" href="#herramientas-oficina">Abrir las herramientas gratuitas</a>
        <a className="underline" href="#atencion-pruebas">Probar atención por WhatsApp</a>
      </nav>
      <EstadoMotor />
      <EstadoFuentes />
      <BandejaPruebas />
      <CalendarioPruebas />
      <Encargos agentes={agentes} onOcupados={actualizarOcupados} onEditarWeb={(pieza, objetivo) => setEntregaWeb({ pieza, objetivo })}
        onAbrirBorradorLocal={pagina => setEntregaWeb({ pagina })}>
        <Sala agentes={agentes} seleccion={seleccion} onSeleccion={seleccionar} ocupados={ocupados} />
      </Encargos>
      <Herramientas agentes={agentes} seleccion={seleccion} onSeleccion={seleccionar} onEditarWeb={pieza => setEntregaWeb({ pieza })} />
      <EditorWeb entregaWeb={entregaWeb} />
    </div>
  );
}

