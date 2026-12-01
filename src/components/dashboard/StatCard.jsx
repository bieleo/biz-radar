import { cn } from "@/lib/utils";

const tones = {
  navy: "bg-[#0B1F33] text-white",
  teal: "bg-[#E6FBF7] text-[#0F766E]",
  sky: "bg-[#EAF3FF] text-[#1D4ED8]",
  amber: "bg-[#FFF6E5] text-[#B45309]",
};

export function StatCard({ label, value, hint, icon: Icon, tone = "teal" }) {
  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </p>
        <span className={cn("grid h-8 w-8 place-items-center rounded-lg", tones[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 font-heading text-3xl font-bold tabular-nums text-primary">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}