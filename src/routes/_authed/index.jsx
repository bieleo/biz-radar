import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, Sparkles, FileText, Trophy, Radar, ShieldCheck, Star } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/dashboard/StatCard";
import { PipelineSummary } from "@/components/dashboard/PipelineSummary";
import { StatusBadge } from "@/components/common/StatusBadge";
import { sectorLabel } from "@/lib/sectors";

export const Route = createFileRoute("/_authed/")({
  head: () => ({ meta: [{ title: "Panel · Radar IA Barcelona" }] }),
  component: DashboardPage,
});

const MONTH_LABEL = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function lastMonths(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - index), 1));
    return {
      key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
      label: MONTH_LABEL[date.getUTCMonth()],
    };
  });
}

function DashboardPage() {
  const { data, isPending } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const [statusRows, enrichedCount, proposalsCount, auditsCount, clientsPage, recentPage] = await Promise.all([
        base44.entities.Candidate.aggregate({ groupBy: "status" }),
        base44.entities.Candidate.count({ enriched: true }),
        base44.entities.Proposal.count(),
        base44.entities.Audit.count(),
        base44.entities.Candidate.filter({ status: "cliente" }, { sort: "-status_changed_date", limit: 200 }),
        base44.entities.Candidate.list({ sort: "-created_date", limit: 6 }),
      ]);

      const counts = {};
      let total = 0;
      for (const row of statusRows?.rows || []) {
        counts[row.status] = row.count;
        total += row.count;
      }

      const months = lastMonths(6).map((month) => {
        const clients = (clientsPage.items || []).filter((candidate) => {
          const date = new Date(candidate.status_changed_date || candidate.updated_date || candidate.created_date);
          return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}` === month.key;
        }).length;
        return { ...month, clients };
      });

      return {
        counts,
        total,
        enrichedCount,
        proposalsCount,
        auditsCount,
        clientsThisMonth: months[months.length - 1]?.clients || 0,
        months,
        recent: recentPage.items || [],
      };
    },
  });

  const stats = data || { counts: {}, total: 0, enrichedCount: 0, proposalsCount: 0, auditsCount: 0, clientsThisMonth: 0, months: [], recent: [] };
  const maxClients = Math.max(1, ...stats.months.map((month) => month.clients));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0EA5A5]">Radar IA Barcelona</p>
          <h1 className="page-title mt-1">Panel</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Negocios de Barcelona que pueden necesitar IA, automatización o una web nueva.
          </p>
        </div>
        <Button asChild className="bg-[#0B1F33] hover:bg-[#132E4A]">
          <Link to="/radar">
            <Radar className="mr-2 h-4 w-4" /> Abrir radar
          </Link>
        </Button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Candidatos" value={isPending ? "…" : stats.total} hint="Negocios guardados en tu radar" icon={Building2} tone="navy" />
        <StatCard label="Enriquecidos" value={isPending ? "…" : stats.enrichedCount} hint={`${stats.auditsCount} auditorías manuales`} icon={Sparkles} tone="teal" />
        <StatCard label="Propuestas" value={isPending ? "…" : stats.proposalsCount} hint="Borradores generados" icon={FileText} tone="sky" />
        <StatCard label="Clientes este mes" value={isPending ? "…" : stats.clientsThisMonth} hint="Métrica principal del radar" icon={Trophy} tone="amber" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <PipelineSummary counts={stats.counts} />

        <section className="panel flex flex-col p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-heading text-base font-semibold text-primary">Clientes por mes</h2>
            <span className="text-[11px] text-muted-foreground">últimos 6 meses</span>
          </div>
          <div className="mt-4 flex flex-1 items-end gap-2">
            {stats.months.map((month) => (
              <div key={month.key} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[11px] font-semibold text-primary">{month.clients}</span>
                <div className="flex h-24 w-full items-end rounded-md bg-muted/60">
                  <div
                    className="w-full rounded-md bg-gradient-to-t from-[#0B1F33] to-[#0EA5A5] transition-all"
                    style={{ height: `${Math.max(6, (month.clients / maxClients) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] uppercase text-muted-foreground">{month.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Solo cuenta negocios que hayas marcado como «cliente». Sin datos inventados ni estimaciones.
          </p>
        </section>
      </div>

      <section className="panel p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-base font-semibold text-primary">Últimos negocios</h2>
          <Link to="/crm" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline">
            Ver CRM <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {stats.recent.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
            <p className="text-sm font-medium text-primary">Tu radar está vacío</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
              Empieza buscando dentistas en el Eixample o inmobiliarias en Sant Martí. Los resultados vienen de
              OpenStreetMap con su fuente y su fecha.
            </p>
            <Button asChild size="sm" className="mt-3 bg-[#0F766E] hover:bg-[#115E59]">
              <Link to="/radar">Buscar negocios</Link>
            </Button>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {stats.recent.map((candidate) => (
              <li key={candidate.id}>
                <Link
                  to="/negocio/$candidateId"
                  params={{ candidateId: candidate.id }}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-muted/30"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {candidate.favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-primary">{candidate.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {sectorLabel(candidate.sector)}
                        {candidate.district ? ` · ${candidate.district}` : ""}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">{candidate.score ?? 0}</span>
                    <StatusBadge status={candidate.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-start">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0B1F33] text-[#2DD4BF]">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div className="text-xs leading-relaxed text-muted-foreground">
          <p className="text-sm font-semibold text-primary">Honestidad de datos</p>
          <p className="mt-1">
            Cada señal se muestra en cuatro estados: <strong>presente</strong>, <strong>ausente</strong>,{" "}
            <strong>no detectado</strong> y <strong>sin datos</strong>. La falta de información nunca se trata como
            ausencia comprobada y nunca se inventan negocios ni contactos.
          </p>
          <p className="mt-1.5">
            Datos de OpenStreetMap y del Àrea Metropolitana de Barcelona con atribución. Sin envío automático de
            comunicaciones (RGPD/LSSI).
          </p>
        </div>
      </section>
    </div>
  );
}