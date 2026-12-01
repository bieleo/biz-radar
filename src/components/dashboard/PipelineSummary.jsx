import { STATUSES } from "@/lib/statuses";

export function PipelineSummary({ counts = {} }) {
  const total = STATUSES.reduce((acc, s) => acc + (counts[s.value] || 0), 0);

  return (
    <section className="panel p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-base font-semibold text-primary">Pipeline</h2>
        <span className="data-value text-xs text-muted-foreground">{total} negocios</span>
      </div>
      <div className="mt-4 space-y-2.5">
        {STATUSES.map((status) => {
          const count = counts[status.value] || 0;
          const pct = total ? Math.round((count / total) * 100) : 0;
          return (
            <div key={status.value} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground">
                {status.label}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(pct, count ? 4 : 0)}%`, backgroundColor: status.color }}
                />
              </div>
              <span className="data-value w-6 text-right text-xs font-semibold text-primary">
                {count}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}