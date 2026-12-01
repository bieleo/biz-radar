import { Star } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUSES } from "@/lib/statuses";
import { cn } from "@/lib/utils";

export function StatusControl({ candidate, onChange, onToggleFavorite }) {
  return (
    <section className="panel p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="field-label">Estado en el CRM</p>
          <Select value={candidate.status || "nuevo"} onValueChange={onChange}>
            <SelectTrigger className="mt-1 h-9 w-[170px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUSES.map((status) => (
                <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label={candidate.favorite ? "Quitar de favoritos" : "Marcar como favorito"}
          className={cn(
            "grid h-9 w-9 place-items-center rounded-lg border transition-colors",
            candidate.favorite
              ? "border-amber-300 bg-amber-50 text-amber-500"
              : "border-border bg-white text-muted-foreground hover:text-amber-500",
          )}
        >
          <Star className={cn("h-4 w-4", candidate.favorite && "fill-amber-400")} />
        </button>
      </div>
    </section>
  );
}