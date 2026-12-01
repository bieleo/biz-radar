import { ScoreRing } from "@/components/candidate/ScoreRing";
import { StatePill } from "@/components/common/StatePill";
import { parseJson } from "@/lib/parse";
import { scoreTone } from "@/lib/scoring";

export function ScoreCard({ enrichment }) {
  const breakdown = parseJson(enrichment?.score_breakdown, []);
  const score = enrichment?.score ?? 0;
  const tone = scoreTone(score);

  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-base font-semibold text-primary">Oportunidad preliminar</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Puntuación explicable: cada punto viene de una señal con su estado. Sin datos no suma.
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone.className}`}>{tone.label}</span>
      </div>

      <div className="mt-4 flex items-center gap-5">
        <ScoreRing value={score} />
        <p className="text-xs leading-relaxed text-muted-foreground">{enrichment?.summary || "Sin análisis todavía."}</p>
      </div>

      {breakdown.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-border pt-3">
          {breakdown.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2">
                <StatePill state={item.state} className="shrink-0" />
                <span className="truncate text-muted-foreground">{item.label}</span>
              </span>
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold ${
                  item.points > 0 ? "text-[#0F766E]" : item.points < 0 ? "text-rose-600" : "text-muted-foreground"
                }`}
              >
                {item.points > 0 ? `+${item.points}` : item.points}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}