import { StatePill } from "@/components/common/StatePill";
import { SIGNAL_KEYS, SIGNAL_STATES } from "@/lib/scoring";
import { parseJson } from "@/lib/parse";

export function SignalsGrid({ enrichment }) {
  const signals = parseJson(enrichment?.signals, {});

  return (
    <section className="panel p-5">
      <h2 className="font-heading text-base font-semibold text-primary">Señales técnicas</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Analizadas en la página de inicio de la web del negocio, respetando robots.txt.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {SIGNAL_KEYS.map(({ key, label }) => {
          const signal = signals[key] || { state: "sin_datos", detail: "Sin análisis." };
          return (
            <div key={key} className="rounded-xl border border-border bg-muted/30 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">{label}</span>
                <StatePill state={signal.state} />
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{signal.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
        {Object.entries(SIGNAL_STATES).map(([key, meta]) => (
          <span key={key} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <StatePill state={key} /> {meta.text}
          </span>
        ))}
      </div>
    </section>
  );
}