import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Globe, Phone, Star, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUSES } from "@/lib/statuses";
import { sectorLabel } from "@/lib/sectors";
import { displayUrl, formatDate } from "@/lib/format";
import { scoreTone } from "@/lib/scoring";

export function CrmList({ items, enrichmentMap = {}, onStatusChange, onDelete, deletingDisabled }) {
  return (
    <div className="panel overflow-hidden">
      <div className="hidden grid-cols-[minmax(0,1fr)_140px_150px_80px_90px] gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid">
        <span>Negocio</span>
        <span>Contacto</span>
        <span>Estado</span>
        <span>Oportunidad</span>
        <span className="text-right">Ficha</span>
      </div>
      <div className="divide-y divide-border">
        {items.map((candidate) => {
          const enrichment = enrichmentMap[candidate.id];
          const tone = scoreTone(candidate.score ?? 0);
          return (
            <div
              key={candidate.id}
              className="grid grid-cols-1 gap-2 px-4 py-3 transition-colors hover:bg-muted/30 sm:grid-cols-[minmax(0,1fr)_140px_150px_80px_90px] sm:items-center sm:gap-3"
            >
              <div className="min-w-0">
                <Link
                  to="/negocio/$candidateId"
                  params={{ candidateId: candidate.id }}
                  className="flex items-center gap-1.5 truncate font-heading text-sm font-semibold text-primary hover:text-[#0F766E]"
                >
                  {candidate.favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />}
                  <span className="truncate">{candidate.name}</span>
                </Link>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {sectorLabel(candidate.sector)}
                  {candidate.district ? ` · ${candidate.district}` : ""}
                  {candidate.enriched ? " · enriquecido" : ""}
                </p>
              </div>

              <div className="flex min-w-0 flex-col gap-0.5 text-[11px] text-muted-foreground">
                {enrichment?.email ? (
                  <span className="truncate">{enrichment.email}</span>
                ) : candidate.website ? (
                  <a
                    href={candidate.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-1 truncate text-[#0F766E] hover:underline"
                  >
                    <Globe className="h-3 w-3 shrink-0" /> {displayUrl(candidate.website)}
                  </a>
                ) : (
                  <span className="italic">Sin web registrada</span>
                )}
                {(enrichment?.phone || candidate.phone) && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3" /> {enrichment?.phone || candidate.phone}
                  </span>
                )}
              </div>

              <div>
                <Select value={candidate.status || "nuevo"} onValueChange={(value) => onStatusChange(candidate, value)}>
                  <SelectTrigger className="h-8 w-full text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((status) => (
                      <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone.className}`}>
                  {candidate.score ?? 0}
                </span>
                <p className="mt-0.5 text-[10px] text-muted-foreground">{tone.label}</p>
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <span className="text-[10px] text-muted-foreground sm:hidden">
                  {formatDate(candidate.updated_date)}
                </span>
                <Link
                  to="/negocio/$candidateId"
                  params={{ candidateId: candidate.id }}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-primary hover:bg-muted"
                >
                  Abrir <ArrowUpRight className="h-3 w-3" />
                </Link>
                <button type="button" aria-label={`Eliminar ${candidate.name} del CRM`} title="Eliminar del CRM"
                  disabled={deletingDisabled} onClick={() => onDelete(candidate)}
                  className="rounded-md p-1.5 text-red-700 hover:bg-red-50 focus-visible:outline-ring disabled:opacity-50">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
