import { useState } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import Sala from "@/components/oficina/Sala";
import EstadoMotor from "@/components/oficina/EstadoMotor";
import CalendarioPruebas from "@/components/oficina/CalendarioPruebas.jsx";
import Encargos from "@/components/oficina/Encargos.jsx";
import EditorWeb from "@/components/oficina/EditorWeb.jsx";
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
      <a className="inline-block text-sm font-medium underline" href="#editor-web">Abrir el editor web</a>
      <EstadoMotor />
      <CalendarioPruebas />
      <Encargos agentes={agentes} onOcupados={actualizarOcupados} onEditarWeb={pieza => setEntregaWeb({ pieza })}>
        <Sala agentes={agentes} seleccion={seleccion} onSeleccion={seleccionar} ocupados={ocupados} />
      </Encargos>
      <EditorWeb entregaWeb={entregaWeb} />
    </div>
  );
}
