import { useState } from "react";
import { Outlet } from "@tanstack/react-router";
import { Menu, LogOut, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/layout/Brand";
import { NavLinks } from "@/components/layout/NavLinks";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { LOCAL_MODE } from "@/lib/local/mode";

function SidebarBody({ onNavigate }) {
  const { user, logout } = useAuth();
  return (
    <div className="flex h-full flex-col bg-[#0B1F33] px-4 py-5">
      <div className="px-2">
        <Brand />
      </div>
      <div className="mt-6 min-h-0 flex-1 overflow-y-auto pr-1">
        <NavLinks onNavigate={onNavigate} />
      </div>
      <div className="mt-3 shrink-0 space-y-3 border-t border-white/10 pt-4">
        <div className="px-2">
          <p className="truncate text-sm font-medium text-white/90">{user?.full_name || user?.email}</p>
          <p className="truncate text-[11px] text-white/40">{user?.email}</p>
        </div>
        {LOCAL_MODE ? <p className="px-2 text-xs text-white/60">Modo local · solo este ordenador</p> : <button
          onClick={() => logout()}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-white/50 transition-colors hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
        </button>}
        <p className="flex items-start gap-1.5 px-2 text-[10px] leading-relaxed text-white/30">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
          Datos públicos con atribución. Sin envío automático de comunicaciones (RGPD/LSSI).
        </p>
      </div>
    </div>
  );
}

export function AppShell() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-[236px] lg:block">
        <SidebarBody />
      </aside>

      <div className="lg:pl-[236px]">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
          <div className="rounded-xl bg-[#0B1F33] px-2 py-1.5">
            <Brand compact />
          </div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[250px] border-0 p-0">
              <SidebarBody onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
        </header>

        <main className="mx-auto w-full max-w-[1240px] px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}