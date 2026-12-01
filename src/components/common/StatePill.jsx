import { signalState } from "@/lib/scoring";
import { cn } from "@/lib/utils";

const toneClasses = {
  green: "bg-teal-50 text-teal-800 border-teal-200",
  red: "bg-rose-50 text-rose-700 border-rose-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  gray: "bg-slate-50 text-slate-500 border-slate-200",
};

export function StatePill({ state, className }) {
  const meta = signalState(state);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        toneClasses[meta.tone],
        className,
      )}
    >
      {meta.label}
    </span>
  );
}