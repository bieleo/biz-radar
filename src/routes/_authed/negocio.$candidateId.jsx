import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { enrichCandidate } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ScoreCard } from "@/components/candidate/ScoreCard";
import { SignalsGrid } from "@/components/candidate/SignalsGrid";
import { OpportunityList } from "@/components/candidate/OpportunityList";
import { ContactsCard } from "@/components/candidate/ContactsCard";
import { CandidateActions } from "@/components/candidate/CandidateActions";
import { AuditPanel } from "@/components/candidate/AuditPanel";
import { ProposalPanel } from "@/components/candidate/ProposalPanel";
import { ActivityTimeline } from "@/components/candidate/ActivityTimeline";
import { StatusControl } from "@/components/candidate/StatusControl";
import { NotesCard } from "@/components/candidate/NotesCard";
import { LinkedInReviewCard } from "@/components/candidate/LinkedInReviewCard";
import { formatDate } from "@/lib/format";
import { sectorLabel } from "@/lib/sectors";

export const Route = createFileRoute("/_authed/negocio/$candidateId")({
  head: () => ({ meta: [{ title: "Ficha de negocio · Radar IA Barcelona" }] }),
  component: CandidatePage,
});

function CandidatePage() {
  const { candidateId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [enriching, setEnriching] = useState(false);

  const candidateQuery = useQuery({
    queryKey: ["candidate", candidateId],
    queryFn: () => base44.entities.Candidate.get(candidateId),
  });
  const enrichmentsQuery = useQuery({
    queryKey: ["enrichments", candidateId],
    queryFn: async () =>
      (await base44.entities.Enrichment.filter({ candidate_id: candidateId }, { sort: "-created_date", limit: 20 })).items,
  });
  const auditsQuery = useQuery({
    queryKey: ["audits", candidateId],
    queryFn: async () =>
      (await base44.entities.Audit.filter({ candidate_id: candidateId }, { sort: "-created_date", limit: 20 })).items,
  });
  const proposalsQuery = useQuery({
    queryKey: ["proposals", candidateId],
    queryFn: async () =>
      (await base44.entities.Proposal.filter({ candidate_id: candidateId }, { sort: "-created_date", limit: 20 })).items,
  });
  const activitiesQuery = useQuery({
    queryKey: ["activities", candidateId],
    queryFn: async () =>
      (await base44.entities.Activity.filter({ candidate_id: candidateId }, { sort: "-created_date", limit: 40 })).items,
  });

  const refresh = async () => {
    await Promise.all(
      ["candidate", "enrichments", "audits", "proposals", "activities"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key, candidateId] }),
      ),
    );
  };

  if (candidateQuery.isPending) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-[#0EA5A5]" /> Cargando ficha…
      </div>
    );
  }

  if (candidateQuery.isError || !candidateQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/crm" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F766E] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Volver al CRM
        </Link>
        <div className="panel p-6 text-sm text-muted-foreground">
          No se ha encontrado esta ficha. Puede que se haya eliminado.
        </div>
      </div>
    );
  }

  const candidate = candidateQuery.data;
  const enrichments = enrichmentsQuery.data || [];
  const enrichment = enrichments[0] || null;
  const audits = auditsQuery.data || [];
  const proposals = proposalsQuery.data || [];
  const activities = activitiesQuery.data || [];

  const enrich = async () => {
    setEnriching(true);
    try {
      await enrichCandidate({ data: { candidateId } });
      await refresh();
      toast.success("Ficha enriquecida con datos públicos.");
    } catch (error) {
      toast.error(error?.message || "No se pudo analizar la web del negocio.");
    } finally {
      setEnriching(false);
    }
  };

  const changeStatus = async (status) => {
    if (status === candidate.status) return;
    try {
      await base44.entities.Candidate.update(candidate.id, {
        status,
        status_changed_date: new Date().toISOString(),
      });
      await base44.entities.Activity.create({
        candidate_id: candidate.id,
        business_name: candidate.name,
        type: "estado",
        from_status: candidate.status,
        to_status: status,
      });
      await refresh();
      toast.success("Estado actualizado.");
    } catch (error) {
      toast.error("No se pudo cambiar el estado.");
    }
  };

  const toggleFavorite = async () => {
    try {
      await base44.entities.Candidate.update(candidate.id, { favorite: !candidate.favorite });
      await base44.entities.Activity.create({
        candidate_id: candidate.id,
        business_name: candidate.name,
        type: "favorito",
        detail: candidate.favorite ? "Quitado de favoritos" : "Marcado como favorito",
      });
      await refresh();
    } catch (error) {
      toast.error("No se pudo actualizar el favorito.");
    }
  };

  const remove = async () => {
    if (!window.confirm(`¿Eliminar «${candidate.name}» del radar? Esta acción no se puede deshacer.`)) return;
    try {
      await base44.entities.Candidate.delete(candidate.id);
      toast.success("Ficha eliminada.");
      navigate({ to: "/crm" });
    } catch (error) {
      toast.error("No se pudo eliminar la ficha.");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link to="/crm" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver al CRM
        </Link>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="page-title truncate">{candidate.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {sectorLabel(candidate.sector)}
              {candidate.district ? ` · ${candidate.district}` : ""}
              {candidate.address ? ` · ${candidate.address}` : ""}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={candidate.status} />
              {candidate.enriched && (
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                  Enriquecido {candidate.last_enriched ? `· ${formatDate(candidate.last_enriched)}` : ""}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button onClick={enrich} disabled={enriching} className="bg-[#0B1F33] hover:bg-[#132E4A]">
              {enriching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              {enriching ? "Analizando…" : enrichment ? "Volver a analizar" : "Analizar web"}
            </Button>
            <Button variant="outline" size="icon" onClick={remove} aria-label="Eliminar ficha">
              <Trash2 className="h-4 w-4 text-rose-600" />
            </Button>
          </div>
        </div>
        <div className="mt-3">
          <CandidateActions candidate={candidate} enrichment={enrichment} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          {enrichment ? (
            <>
              <ScoreCard enrichment={enrichment} />
              <SignalsGrid enrichment={enrichment} />
              <OpportunityList enrichment={enrichment} />
            </>
          ) : (
            <section className="panel p-5">
              <h2 className="font-heading text-base font-semibold text-primary">Sin análisis todavía</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Pulsa «Analizar web» para visitar el sitio del negocio (respetando robots.txt) y extraer contactos,
                señales técnicas e indicios de oportunidad. Si no consta web, se marcará como tal sin inventar datos.
              </p>
            </section>
          )}

          <AuditPanel candidate={candidate} audits={audits} onSaved={refresh} />
          <ProposalPanel candidate={candidate} proposal={proposals[0]} onChanged={refresh} />
          <ActivityTimeline activities={activities} />
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-6 lg:self-start">
          <StatusControl candidate={candidate} onChange={changeStatus} onToggleFavorite={toggleFavorite} />
          <ContactsCard candidate={candidate} enrichment={enrichment} />
          <LinkedInReviewCard key={candidate.id} candidate={candidate} enrichment={enrichment} onSaved={refresh} />
          <NotesCard candidate={candidate} onSaved={refresh} />
          <section className="panel p-4 text-[11px] leading-relaxed text-muted-foreground">
            <p className="field-label">Fuente del registro</p>
            <p className="mt-1 text-sm font-medium text-primary">{candidate.source_label || "—"}</p>
            <p>Consultado el {formatDate(candidate.source_date)}</p>
            <p>Confianza del registro: {candidate.confidence ?? "—"}%</p>
            {candidate.external_id?.startsWith("node/") || candidate.external_id?.startsWith("way/") || candidate.external_id?.startsWith("relation/") ? (
              <a
                href={`https://www.openstreetmap.org/${candidate.external_id}`}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-1.5 inline-flex items-center gap-1 font-medium text-[#0F766E] hover:underline"
              >
                Ver en OpenStreetMap <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            <p className="mt-2 border-t border-border pt-2">
              Datos públicos usados solo para contacto comercial legítimo. Sin envío automático de comunicaciones
              (RGPD/LSSI).
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
