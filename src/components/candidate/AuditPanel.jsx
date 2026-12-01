import { useEffect, useState } from "react";
import { ClipboardCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDate } from "@/lib/format";
import { parseJson } from "@/lib/parse";

const AUDIT_ITEMS = [
  { key: "carga", label: "La web carga correctamente y rápido" },
  { key: "movil", label: "Se ve bien en el móvil" },
  { key: "contacto", label: "Teléfono, email o WhatsApp visibles" },
  { key: "formulario", label: "Tiene formulario o reserva online" },
  { key: "maps", label: "Ficha de Google con reseñas recientes" },
  { key: "redes", label: "Publica en redes con regularidad" },
  { key: "respuesta", label: "Responde a mensajes online" },
  { key: "precios", label: "Servicios y precios claros" },
];

export function AuditPanel({ candidate, audits, onSaved }) {
  const latest = audits?.[0];
  const [checks, setChecks] = useState({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (latest) {
      setChecks(parseJson(latest.checklist, []).reduce((acc, item) => ({ ...acc, [item.key]: !!item.checked }), {}));
      setNotes(latest.notes || "");
    }
  }, [latest?.id]);

  const checkedCount = Object.values(checks).filter(Boolean).length;
  const score = Math.round((checkedCount / AUDIT_ITEMS.length) * 100);

  const save = async () => {
    setSaving(true);
    try {
      const checklist = AUDIT_ITEMS.map((item) => ({ key: item.key, label: item.label, checked: !!checks[item.key] }));
      await base44.entities.Audit.create({
        candidate_id: candidate.id,
        website: candidate.website || "",
        checklist: JSON.stringify(checklist),
        notes,
        score,
        created_label: new Date().toISOString(),
      });
      await base44.entities.Activity.create({
        candidate_id: candidate.id,
        business_name: candidate.name,
        type: "auditoria",
        detail: `Auditoría manual guardada · estado digital ${score}/100`,
      });
      toast.success("Auditoría guardada.");
      onSaved?.();
    } catch (error) {
      toast.error("No se pudo guardar la auditoría.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-primary">Auditoría manual</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Complementa el análisis automático. Marca lo que hayas comprobado tú mismo.
          </p>
        </div>
        <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-primary">
          {score}/100
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {AUDIT_ITEMS.map((item) => (
          <label key={item.key} className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 text-xs text-foreground hover:bg-muted/50">
            <Checkbox
              checked={!!checks[item.key]}
              onCheckedChange={(value) => setChecks((prev) => ({ ...prev, [item.key]: !!value }))}
              className="mt-0.5"
            />
            <span className="leading-snug">{item.label}</span>
          </label>
        ))}
      </div>

      <Textarea
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Observaciones de la auditoría (opcional)"
        rows={2}
        className="mt-3 text-sm"
      />

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-[10px] text-muted-foreground">
          {latest ? `Última auditoría: ${formatDate(latest.created_date, true)}` : "Sin auditorías previas"}
        </p>
        <Button size="sm" onClick={save} disabled={saving} className="h-8 bg-[#0B1F33] hover:bg-[#132E4A]">
          {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />}
          Guardar auditoría
        </Button>
      </div>
    </section>
  );
}