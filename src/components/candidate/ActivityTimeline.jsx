import { formatDate } from "@/lib/format";
import { statusMeta } from "@/lib/statuses";

const TYPE_LABEL = {
  alta: "Alta",
  enriquecido: "Enriquecido",
  auditoria: "Auditoría",
  propuesta: "Propuesta",
  estado: "Cambio de estado",
  nota: "Nota",
  favorito: "Favorito",
};

export function ActivityTimeline({ activities = [] }) {
  if (!activities.length) {
    return (
      <section className="panel p-5">
        <h2 className="font-heading text-base font-semibold text-primary">Historial</h2>
        <p className="mt-2 text-xs text-muted-foreground">Todavía no hay actividad registrada para este negocio.</p>
      </section>
    );
  }

  return (
    <section className="panel p-5">
      <h2 className="font-heading text-base font-semibold text-primary">Historial</h2>
      <ol className="mt-3 space-y-3">
        {activities.map((activity) => (
          <li key={activity.id} className="flex gap-3">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0EA5A5]" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-primary">
                {TYPE_LABEL[activity.type] || activity.type}
                {activity.from_status && activity.to_status && (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    · {statusMeta(activity.from_status).label} → {statusMeta(activity.to_status).label}
                  </span>
                )}
              </p>
              {activity.detail && <p className="text-[11px] leading-relaxed text-muted-foreground">{activity.detail}</p>}
              <p className="text-[10px] text-muted-foreground/70">{formatDate(activity.created_date, true)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}