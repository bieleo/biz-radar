import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, Plus, Search, Sparkles, Star, Users } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { deleteCrmCandidate, enrichCandidate } from "@/lib/server-fns";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CrmList } from "@/components/crm/CrmList";
import { ManualBusinessDialog } from "@/components/radar/ManualBusinessDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUSES } from "@/lib/statuses";
import { candidatesToCsv, downloadCsv } from "@/lib/csv";

export const Route = createFileRoute("/_authed/crm")({
  head: () => ({ meta: [{ title: "CRM · Biz Radar" }] }),
  component: CrmPage,
});

function CrmPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("todos");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [search, setSearch] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const candidatesQuery = useQuery({
    queryKey: ["crm-candidates"],
    queryFn: async () => (await base44.entities.Candidate.list({ sort: "-created_date", limit: 300 })).items,
  });
  const enrichmentsQuery = useQuery({
    queryKey: ["crm-enrichments"],
    queryFn: async () => (await base44.entities.Enrichment.list({ sort: "-created_date", limit: 500 })).items,
  });

  const enrichmentMap = useMemo(() => {
    const map = {};
    for (const item of enrichmentsQuery.data || []) {
      if (!map[item.candidate_id]) map[item.candidate_id] = item;
    }
    return map;
  }, [enrichmentsQuery.data]);

  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (candidatesQuery.data || []).filter((candidate) => {
      if (status !== "todos" && candidate.status !== status) return false;
      if (onlyFavorites && !candidate.favorite) return false;
      if (!term) return true;
      return [candidate.name, candidate.address, candidate.district]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(term));
    });
  }, [candidatesQuery.data, status, onlyFavorites, search]);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["crm-candidates"] }),
      queryClient.invalidateQueries({ queryKey: ["crm-enrichments"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);

  const changeStatus = async (candidate, nextStatus) => {
    try {
      await base44.entities.Candidate.update(candidate.id, {
        status: nextStatus,
        status_changed_date: new Date().toISOString(),
      });
      await base44.entities.Activity.create({
        candidate_id: candidate.id,
        business_name: candidate.name,
        type: "estado",
        from_status: candidate.status,
        to_status: nextStatus,
      });
      await refresh();
    } catch (error) {
      toast.error("No se pudo cambiar el estado.");
    }
  };

  const confirmDeletion = async () => {
    if (!toDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteCrmCandidate({ data: { candidateId: toDelete.id } });
      queryClient.setQueryData(["crm-candidates"], rows => rows?.filter(row => row.id !== toDelete.id));
      setToDelete(null);
      toast.success("Negocio eliminado del CRM.");
    } catch {
      toast.error("No se pudo completar la eliminación. Puedes volver a intentarlo.");
    } finally {
      await queryClient.invalidateQueries();
      setDeleting(false);
    }
  };

  const exportCsv = async () => {
    if (!items.length) {
      toast.info("No hay negocios que exportar con estos filtros.");
      return;
    }
    const rows = items.map((candidate) => ({
      candidate,
      email: enrichmentMap[candidate.id]?.email || "",
      whatsapp: enrichmentMap[candidate.id]?.whatsapp || "",
    }));
    downloadCsv(`radar-ia-barcelona-${new Date().toISOString().slice(0, 10)}.csv`, candidatesToCsv(rows));
    toast.success("CSV exportado, compatible con Excel.");
  };

  const enrichVisible = async () => {
    const pending = items.filter((candidate) => !candidate.enriched);
    if (!pending.length) {
      toast.info("Todos los negocios visibles ya están enriquecidos.");
      return;
    }
    setEnriching(true);
    setProgress({ done: 0, total: pending.length });
    let ok = 0;
    for (const [index, candidate] of pending.entries()) {
      try {
        await enrichCandidate({ data: { candidateId: candidate.id } });
        ok += 1;
      } catch {
        // Si una web falla, se registra en su ficha y seguimos con la siguiente.
      }
      setProgress({ done: index + 1, total: pending.length });
    }
    setEnriching(false);
    await refresh();
    toast.success(`${ok} de ${pending.length} fichas enriquecidas.`);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0EA5A5]">Seguimiento</p>
          <h1 className="page-title mt-1">CRM</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Tus negocios guardados, con estado, puntuación y contacto localizado.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setManualOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Alta manual
          </Button>
          <Button variant="outline" onClick={exportCsv}>
            <Download className="mr-2 h-4 w-4" /> Exportar CSV
          </Button>
          <Button onClick={enrichVisible} disabled={enriching || !items.length} className="bg-[#0B1F33] hover:bg-[#132E4A]">
            {enriching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {enriching ? `Enriqueciendo ${progress.done}/${progress.total}` : "Enriquecer visibles"}
          </Button>
        </div>
      </header>

      <div className="panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, dirección o distrito"
            className="h-9 pl-9"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 sm:w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos los estados</SelectItem>
            {STATUSES.map((option) => (
              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant={onlyFavorites ? "default" : "outline"}
          size="sm"
          className={`h-9 ${onlyFavorites ? "bg-amber-500 hover:bg-amber-600" : ""}`}
          onClick={() => setOnlyFavorites((prev) => !prev)}
        >
          <Star className={`mr-1.5 h-4 w-4 ${onlyFavorites ? "fill-white" : ""}`} /> Favoritos
        </Button>
      </div>

      {candidatesQuery.isPending ? (
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#0EA5A5]" /> Cargando tu CRM…
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Users} title="Todavía no hay negocios con estos filtros">
          Busca negocios en el radar y guárdalos, o da de alta uno que conozcas manualmente.
        </EmptyState>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {items.length} negocios · {items.filter((item) => item.enriched).length} enriquecidos
          </p>
          <CrmList items={items} enrichmentMap={enrichmentMap} onStatusChange={changeStatus} onDelete={setToDelete} deletingDisabled={enriching || deleting} />
        </>
      )}

      <ManualBusinessDialog open={manualOpen} onOpenChange={setManualOpen} onCreated={refresh} />
      <AlertDialog open={Boolean(toDelete)} onOpenChange={open => { if (!open && !deleting) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar «{toDelete?.name}» del CRM?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán la ficha, sus actividades, análisis, propuestas y tareas asociadas. Esta acción es permanente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <Button variant="destructive" disabled={deleting} onClick={confirmDeletion}>
              {deleting ? "Eliminando…" : "Eliminar negocio"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
