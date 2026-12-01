import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Copy, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authed/propuestas")({
  head: () => ({ meta: [{ title: "Propuestas · Radar IA Barcelona" }] }),
  component: ProposalsPage,
});

const STATUS_STYLE = {
  borrador: "bg-slate-100 text-slate-700",
  revisada: "bg-blue-100 text-blue-800",
  enviada: "bg-amber-100 text-amber-800",
  aceptada: "bg-teal-100 text-teal-800",
  descartada: "bg-rose-100 text-rose-700",
};

function ProposalsPage() {
  const [status, setStatus] = useState("todas");
  const [open, setOpen] = useState(null);

  const proposalsQuery = useQuery({
    queryKey: ["proposals"],
    queryFn: async () => (await base44.entities.Proposal.list({ sort: "-created_date", limit: 100 })).items,
  });

  const items = (proposalsQuery.data || []).filter((proposal) => status === "todas" || proposal.status === status);

  const copy = async (content) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Propuesta copiada.");
    } catch {
      toast.error("No se pudo copiar.");
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0EA5A5]">Comercial</p>
          <h1 className="page-title mt-1">Propuestas</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Borradores generados desde cada ficha. Se revisan y se envían a mano, nunca de forma automática.
          </p>
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 sm:w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas</SelectItem>
            <SelectItem value="borrador">Borrador</SelectItem>
            <SelectItem value="revisada">Revisada</SelectItem>
            <SelectItem value="enviada">Enviada</SelectItem>
            <SelectItem value="aceptada">Aceptada</SelectItem>
            <SelectItem value="descartada">Descartada</SelectItem>
          </SelectContent>
        </Select>
      </header>

      {proposalsQuery.isPending ? (
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#0EA5A5]" /> Cargando propuestas…
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={FileText} title="Todavía no hay propuestas">
          Abre la ficha de un negocio enriquecido y genera un borrador con sus datos, señales y auditoría.
        </EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((proposal) => (
            <article key={proposal.id} className="panel flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-heading text-sm font-semibold text-primary">{proposal.business_name}</h2>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{formatDate(proposal.created_date, true)}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLE[proposal.status] || STATUS_STYLE.borrador}`}>
                  {proposal.status}
                </span>
              </div>

              <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                {String(proposal.content || "").slice(0, 220)}…
              </p>

              <div className="mt-3 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="rounded-md bg-muted px-2 py-1">
                  {proposal.setup_price ?? "—"} € instalación
                </span>
                <span className="rounded-md bg-muted px-2 py-1">{proposal.monthly_price ?? "—"} €/mes</span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button variant="ghost" size="sm" className="h-8 px-2 text-[11px]" onClick={() => copy(proposal.content)}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="h-8 text-[11px]" onClick={() => setOpen(proposal)}>
                    Leer completa
                  </Button>
                  <Button asChild size="sm" className="h-8 bg-[#0B1F33] text-[11px] hover:bg-[#132E4A]">
                    <Link to="/negocio/$candidateId" params={{ candidateId: proposal.candidate_id }}>Ver ficha</Link>
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{open?.business_name}</DialogTitle>
          </DialogHeader>
          <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">{open?.content}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}