import { useEffect, useState } from "react";
import { Copy, FileText, Loader2, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { generateProposal } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sectorByValue } from "@/lib/sectors";
import { formatDate } from "@/lib/format";

const PROPOSAL_STATUS = [
  { value: "borrador", label: "Borrador" },
  { value: "revisada", label: "Revisada" },
  { value: "enviada", label: "Enviada" },
  { value: "aceptada", label: "Aceptada" },
  { value: "descartada", label: "Descartada" },
];

export function ProposalPanel({ candidate, proposal, onChanged }) {
  const sector = sectorByValue(candidate.sector);
  const [content, setContent] = useState("");
  const [setup, setSetup] = useState(sector?.setup || 950);
  const [monthly, setMonthly] = useState(sector?.monthly || 129);
  const [status, setStatus] = useState("borrador");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!proposal) {
      setContent("");
      setSetup(sector?.setup || 950);
      setMonthly(sector?.monthly || 129);
      setStatus("borrador");
      return;
    }
    setContent(proposal.content || "");
    setSetup(proposal.setup_price ?? sector?.setup ?? 950);
    setMonthly(proposal.monthly_price ?? sector?.monthly ?? 129);
    setStatus(proposal.status || "borrador");
  }, [proposal?.id]);

  const generate = async () => {
    setGenerating(true);
    try {
      const created = await generateProposal({ data: { candidateId: candidate.id } });
      setContent(created.content);
      setSetup(created.setup_price);
      setMonthly(created.monthly_price);
      setStatus(created.status || "borrador");
      toast.success("Borrador generado. Revísalo antes de enviarlo.");
      onChanged?.();
    } catch (error) {
      toast.error("No se pudo generar el borrador. Inténtalo de nuevo.");
    } finally {
      setGenerating(false);
    }
  };

  const save = async () => {
    if (!proposal) return;
    setSaving(true);
    try {
      await base44.entities.Proposal.update(proposal.id, {
        content,
        setup_price: Number(setup) || 0,
        monthly_price: Number(monthly) || 0,
        status,
      });
      toast.success("Propuesta guardada.");
      onChanged?.();
    } catch (error) {
      toast.error("No se pudo guardar la propuesta.");
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Propuesta copiada al portapapeles.");
    } catch {
      toast.error("No se pudo copiar.");
    }
  };

  return (
    <section className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-primary">Propuesta comercial</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Borrador redactado con los datos del enriquecido y la auditoría. Nunca se envía automáticamente.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {proposal && (
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-8 w-[130px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROPOSAL_STATUS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" onClick={generate} disabled={generating} className="h-8 bg-[#0B1F33] hover:bg-[#132E4A]">
            {generating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : proposal ? <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> : <FileText className="mr-1.5 h-3.5 w-3.5" />}
            {generating ? "Redactando…" : proposal ? "Regenerar" : "Generar borrador"}
          </Button>
        </div>
      </div>

      {!proposal && !content && (
        <p className="mt-4 rounded-xl border border-dashed border-border bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
          Todavía no hay propuesta. Al generarla se usarán los datos verificados, los indicios detectados y las
          recomendaciones de {sector?.label || "este sector"} con precios orientativos editables.
        </p>
      )}

      {(proposal || content) && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Instalación (€)</span>
              <Input type="number" value={setup} onChange={(event) => setSetup(event.target.value)} className="mt-1 h-9" />
            </label>
            <label className="block">
              <span className="field-label">Mantenimiento (€/mes)</span>
              <Input type="number" value={monthly} onChange={(event) => setMonthly(event.target.value)} className="mt-1 h-9" />
            </label>
          </div>

          <Textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={14}
            className="mt-3 font-body text-[13px] leading-relaxed"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-muted-foreground">
              {proposal ? `Creada el ${formatDate(proposal.created_date, true)}` : "Borrador sin guardar"}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-8" onClick={copy}>
                <Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar
              </Button>
              <Button size="sm" className="h-8 bg-[#0F766E] hover:bg-[#115E59]" onClick={save} disabled={!proposal || saving}>
                {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                Guardar cambios
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}