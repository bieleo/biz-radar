import { lazy, useState } from "react";
import { createFileRoute, ClientOnly, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Loader2, MapPinned, Plus, Radar as RadarIcon, Save } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { searchBusinesses } from "@/lib/server-fns";
import { SearchForm } from "@/components/radar/SearchForm";
import { ResultsList } from "@/components/radar/ResultsList";
import { ManualBusinessDialog } from "@/components/radar/ManualBusinessDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

const MapPanel = lazy(() => import("@/components/radar/MapPanel"));

export const Route = createFileRoute("/_authed/radar")({
  head: () => ({ meta: [{ title: "Radar · Radar IA Barcelona" }] }),
  component: RadarPage,
});

function RadarPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ district: "todas", sector: "dentistas", limit: 25, source: "todas" });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedIds, setSavedIds] = useState({});
  const [selectedKey, setSelectedKey] = useState(null);
  const [savingKey, setSavingKey] = useState("");
  const [savingAll, setSavingAll] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const runSearch = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await searchBusinesses({ data: filters });
      setResult(response);
      setSelectedKey(null);
      const existing = await base44.entities.Candidate.list({ limit: 300 });
      const map = {};
      for (const candidate of existing.items) {
        if (candidate.dedupe_key) map[candidate.dedupe_key] = candidate.id;
      }
      setSavedIds(map);
      if (response.note) toast.info(response.note);
    } catch (err) {
      setResult(null);
      setError(err?.message || "No se pudo completar la búsqueda. Inténtalo de nuevo en unos segundos.");
    } finally {
      setLoading(false);
    }
  };

  const saveOne = async (item) => {
    const key = item.dedupe_key || item.external_id;
    setSavingKey(key);
    try {
      const existing = await base44.entities.Candidate.filter({ dedupe_key: item.dedupe_key }, { limit: 1 });
      if (existing.items.length) {
        setSavedIds((prev) => ({ ...prev, [key]: existing.items[0].id }));
        toast.info("Ese negocio ya estaba en tu CRM.");
        return existing.items[0];
      }
      const created = await base44.entities.Candidate.create(item);
      await base44.entities.Activity.create({
        candidate_id: created.id,
        business_name: created.name,
        type: "alta",
        detail: `Alta desde ${item.source_label}`,
      });
      setSavedIds((prev) => ({ ...prev, [key]: created.id }));
      toast.success(`${item.name} guardado en el CRM.`);
      return created;
    } catch (err) {
      toast.error("No se pudo guardar el negocio.");
      return null;
    } finally {
      setSavingKey("");
    }
  };

  const saveAll = async () => {
    const pending = (result?.items || []).filter((item) => !savedIds[item.dedupe_key || item.external_id]);
    if (!pending.length) {
      toast.info("Todos los resultados visibles ya están guardados.");
      return;
    }
    setSavingAll(true);
    let saved = 0;
    for (const item of pending) {
      const created = await saveOne(item);
      if (created) saved += 1;
    }
    setSavingAll(false);
    toast.success(`${saved} negocios añadidos al CRM.`);
  };

  const items = result?.items || [];

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0EA5A5]">Búsqueda real</p>
          <h1 className="page-title mt-1">Radar de negocios</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Negocios de Barcelona por distrito y sector, con su fuente y su fecha. Guarda los que te interesen
            y enriquécelos desde el CRM.
          </p>
        </div>
        <Button variant="outline" onClick={() => setManualOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> Alta manual
        </Button>
      </header>

      <SearchForm filters={filters} onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))} onSubmit={runSearch} loading={loading} />

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">La búsqueda no se pudo completar</p>
            <p className="mt-0.5 text-xs leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#0EA5A5]" />{" "}
          {filters.source === "censo"
            ? "Consultando el censo municipal…"
            : filters.source === "osm"
              ? "Consultando OpenStreetMap…"
              : "Consultando todas las fuentes…"}
        </div>
      )}

      {!loading && !result && !error && (
        <EmptyState icon={RadarIcon} title="Elige distrito y sector para empezar">
          La búsqueda consulta todas las fuentes disponibles en directo: OpenStreetMap y el censo municipal.
          Solo se muestran negocios con nombre y coordenadas publicados en la fuente, y cada ficha indica su
          procedencia, su fecha de consulta y su confianza.
        </EmptyState>
      )}

      {!loading && result && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              <strong className="text-primary">{items.length}</strong> resultados · {result.source} ·{" "}
              {formatDate(result.fetched_at, true)}
              {result.endpoint ? ` · ${result.endpoint}` : ""}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={savingAll || !items.length}
              onClick={saveAll}
              className="h-7 text-[11px]"
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> {savingAll ? "Guardando…" : "Guardar visibles"}
            </Button>
          </div>

          {items.length === 0 ? (
            <EmptyState icon={MapPinned} title="Sin resultados en esta combinación">
              {result.note || "Prueba con otro distrito o sector."}
            </EmptyState>
          ) : (
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
              <ResultsList
                items={items}
                savedIds={savedIds}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
                onSave={saveOne}
                savingKey={savingKey}
              />
              <div className="lg:sticky lg:top-6 lg:self-start">
                <ClientOnly fallback={<div className="h-[380px] animate-pulse rounded-2xl bg-muted lg:h-[560px]" />}>
                  <MapPanel
                    items={items}
                    selectedKey={selectedKey}
                    onSelect={setSelectedKey}
                    center={result.district_center}
                  />
                </ClientOnly>
                <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                  Límites de distrito: Àrea Metropolitana de Barcelona (CC BY 4.0). Datos de{" "}
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
                    OpenStreetMap
                  </a>
                  .
                </p>
              </div>
            </div>
          )}
        </>
      )}

      <ManualBusinessDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        onCreated={(created) => navigate({ to: "/negocio/$candidateId", params: { candidateId: created.id } })}
      />
    </div>
  );
}