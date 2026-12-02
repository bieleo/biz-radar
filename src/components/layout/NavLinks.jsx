import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Radar, KanbanSquare, FileText, Database, BarChart3, Megaphone, Mail, Bot, Workflow, Plug, Activity, Settings, Users, Code2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { LOCAL_MODE } from "@/lib/local/mode";

const items = [
  { to: "/", label: "Panel", icon: LayoutDashboard },
  { to: "/radar", label: "Radar", icon: Radar },
  ...(LOCAL_MODE ? [{ to: "/oficina", label: "Oficina de agentes", icon: Users }] : []),
  { to: "/crm", label: "CRM", icon: KanbanSquare },
  { to: "/propuestas", label: "Propuestas", icon: FileText },
];

const modules = [
  ["datos","Datos",Database],["analiticas","Analíticas",BarChart3],["marketing","Marketing",Megaphone],
  ["correos","Correos electrónicos",Mail],["agentes","Asistente IA",Bot],["automatizaciones","Flujos y tareas",Workflow],
  ["integraciones","Integraciones",Plug],["monitoreo","Monitoreo",Activity],["api","API y exportación",Code2],
  ["usuarios","Usuarios",Users],["configuracion","Configuración",Settings]
];
export function NavLinks({ onNavigate }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-white/10 text-white"
                : "text-white/60 hover:bg-white/5 hover:text-white",
            )}
          >
            <span
              className={cn(
                "absolute left-0 h-5 w-[3px] rounded-full bg-[#2DD4BF] transition-opacity",
                active ? "opacity-100" : "opacity-0",
              )}
            />
            <Icon className={cn("h-[17px] w-[17px]", active ? "text-[#2DD4BF]" : "text-white/45")} />
            {item.label}
          </Link>
        );
      })}
      {LOCAL_MODE && <>
        <p className="px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-widest text-white/40">Administración</p>
        {modules.map(([module,label,Icon]) => {
          const active = pathname === "/gestion/" + module;
          return <Link key={module} to="/gestion/$module" params={{module}} onClick={onNavigate}
            className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium",active?"bg-white/10 text-white":"text-white/60 hover:bg-white/5 hover:text-white")}>
            <Icon className={cn("h-[17px] w-[17px]",active?"text-[#2DD4BF]":"text-white/45")} />{label}
          </Link>;
        })}
      </>}
    </nav>
  );
}
