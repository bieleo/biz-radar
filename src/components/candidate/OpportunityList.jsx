import { AlertTriangle, Lightbulb } from "lucide-react";
import { parseJson } from "@/lib/parse";

export function OpportunityList({ enrichment }) {
  const opportunities = parseJson(enrichment?.opportunities, []);
  const absences = parseJson(enrichment?.absences, []);

  return (
    <section className="panel p-5">
      <h2 className="font-heading text-base font-semibold text-primary">Indicios y ausencias</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Los indicios son hipótesis a validar. Las ausencias comprobadas son hechos observados en la web.
      </p>

      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
            <Lightbulb className="h-3.5 w-3.5" /> Indicios de oportunidad
          </p>
          {opportunities.length ? (
            <ul className="mt-2 space-y-2">
              {opportunities.map((item, index) => (
                <li key={`${item.label}-${index}`} className="rounded-lg border border-border bg-muted/30 px-2.5 py-2">
                  <p className="text-xs font-semibold text-primary">{item.label}</p>
                  {item.detail && <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{item.detail}</p>}
                  {item.origin && <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground/70">{item.origin}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs italic text-muted-foreground">Sin indicios registrados.</p>
          )}
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
            <AlertTriangle className="h-3.5 w-3.5" /> Ausencias comprobadas
          </p>
          {absences.length ? (
            <ul className="mt-2 space-y-1.5">
              {absences.map((item) => (
                <li key={item.label} className="text-xs text-primary">
                  <span className="font-medium">{item.label}</span>
                  {item.detail && <span className="block text-[11px] text-muted-foreground">{item.detail}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs italic text-muted-foreground">
              Ninguna ausencia comprobada: si no hay datos, no se afirma nada.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}