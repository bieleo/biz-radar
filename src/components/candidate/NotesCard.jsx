import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function NotesCard({ candidate, onSaved }) {
  const [notes, setNotes] = useState(candidate.notes || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNotes(candidate.notes || "");
  }, [candidate.id]);

  const save = async () => {
    setSaving(true);
    try {
      await base44.entities.Candidate.update(candidate.id, { notes });
      await base44.entities.Activity.create({
        candidate_id: candidate.id,
        business_name: candidate.name,
        type: "nota",
        detail: "Notas actualizadas",
      });
      toast.success("Notas guardadas.");
      onSaved?.();
    } catch (error) {
      toast.error("No se pudieron guardar las notas.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel p-5">
      <h2 className="font-heading text-base font-semibold text-primary">Notas</h2>
      <Textarea
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={4}
        placeholder="Llamadas, objeciones, siguientes pasos…"
        className="mt-2 text-sm"
      />
      <Button size="sm" variant="outline" className="mt-2 h-8" onClick={save} disabled={saving}>
        {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
        Guardar notas
      </Button>
    </section>
  );
}