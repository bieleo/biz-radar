import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Radar, KanbanSquare, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", label: "Panel", icon: LayoutDashboard },
  { to: "/radar", label: "Radar", icon: Radar },
  { to: "/crm", label: "CRM", icon: KanbanSquare },
  { to: "/propuestas", label: "Propuestas", icon: FileText },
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
    </nav>
  );
}