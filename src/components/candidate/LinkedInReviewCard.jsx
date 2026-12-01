import { useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { linkedinSearch, linkedinUrl } from "@/lib/linkedin";

export function LinkedInReviewCard({ candidate, enrichment, onSaved }) {
  const [saving, setSaving] = useState(false);
  const company = linkedinUrl(candidate.linkedin_company_url) || linkedinUrl(enrichment?.linkedin);
  const evidence = linkedinUrl(candidate.linkedin_evidence_url, true);

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const companyInput = String(form.get("company") ?? "").trim();
    const observation = String(form.get("observation") ?? "").trim();
    const evidenceInput = String(form.get("evidence") ?? "").trim();
    const companyUrl = linkedinUrl(companyInput);
    const evidenceUrl = linkedinUrl(evidenceInput, true);
    const published = form.get("kind") === "publicada";
    if (companyInput && !companyUrl) return toast.error("Usa el enlace de una página de empresa de LinkedIn.");
    if ((evidenceInput && !evidenceUrl) || (published && (!observation || !evidenceUrl))) {
      return toast.error("Para guardar una necesidad publicada, añade una observación y el enlace directo a la publicación u oferta.");
    }

    setSaving(true);
    try {
      await base44.entities.Candidate.update(candidate.id, {
        linkedin_company_url: companyUrl,
        linkedin_observation: observation,
        linkedin_evidence_url: evidenceUrl,
        linkedin_observation_kind: published ? "publicada" : "indicio",
      });
      await onSaved();
      toast.success("Revisión de LinkedIn guardada.");
    } catch {
      toast.error("No se pudo actualizar la revisión de LinkedIn.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel space-y-3 p-5 text-sm">
      <h2 className="font-heading text-base font-semibold text-primary">LinkedIn y necesidades</h2>
      <a className="font-medium text-primary underline" href={company || linkedinSearch(candidate.name)}
        target="_blank" rel="noopener noreferrer">{company ? "Ver empresa en LinkedIn" : "Buscar empresa en LinkedIn"}</a>
      {candidate.linkedin_observation && (
        <div className="break-words">
          <strong>{candidate.linkedin_observation_kind === "publicada" && evidence ? "Necesidad publicada por la empresa" : "Indicio por comprobar"}</strong>
          <p className="whitespace-pre-wrap">{candidate.linkedin_observation}</p>
          {evidence && <a className="text-primary underline" href={evidence} target="_blank" rel="noopener noreferrer">Abrir evidencia</a>}
        </div>
      )}
      <details>
        <summary className="cursor-pointer font-medium">Registrar o editar revisión</summary>
        <form className="mt-2 grid gap-2" onSubmit={save}>
          <label>Página de empresa<Input name="company" type="url" maxLength={500} defaultValue={company} /></label>
          <label>Datos o necesidad observada<Textarea name="observation" rows={3} maxLength={1000} defaultValue={candidate.linkedin_observation} /></label>
          <label>Tipo de observación
            <select className="block h-9 w-full rounded-md border border-input bg-background px-2" name="kind"
              defaultValue={candidate.linkedin_observation_kind || "indicio"}>
              <option value="indicio">Indicio por comprobar</option>
              <option value="publicada">Necesidad publicada por la empresa</option>
            </select>
          </label>
          <label>Enlace a la publicación u oferta<Input name="evidence" type="url" maxLength={2000} defaultValue={evidence} /></label>
          <Button type="submit" size="sm" disabled={saving} className="justify-self-start">{saving ? "Guardando…" : "Guardar revisión"}</Button>
        </form>
      </details>
    </section>
  );
}
