import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BARCELONA_CENTER, DISTRICTS, districtByName } from "@/lib/districts";
import { SECTORS } from "@/lib/sectors";
import { dedupeKey } from "@/lib/format";

const emptyForm = {
  name: "",
  sector: "dentistas",
  district: "Eixample",
  address: "",
  website: "",
  phone: "",
  notes: "",
};

export function ManualBusinessDialog({ open, onOpenChange, onCreated }) {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error("El nombre del negocio es obligatorio.");
      return;
    }
    setSaving(true);
    try {
      const district = districtByName(form.district);
      const center = district?.center || BARCELONA_CENTER;
      const created = await base44.entities.Candidate.create({
        name: form.name.trim(),
        sector: form.sector,
        district: form.district,
        address: form.address.trim(),
        website: form.website.trim(),
        phone: form.phone.trim(),
        notes: form.notes.trim(),
        lat: center[0],
        lng: center[1],
        source: "manual",
        source_label: "Alta manual",
        source_date: new Date().toISOString().slice(0, 10),
        confidence: 100,
        status: "nuevo",
        favorite: false,
        dedupe_key: dedupeKey(form.name, form.address),
      });
      await base44.entities.Activity.create({
        candidate_id: created.id,
        business_name: created.name,
        type: "alta",
        detail: "Alta manual con datos verificados por el usuario",
      });
      toast.success("Negocio añadido al CRM.");
      setForm(emptyForm);
      onOpenChange(false);
      onCreated?.(created);
    } catch (error) {
      toast.error("No se pudo guardar el negocio.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Alta manual de un negocio</DialogTitle>
          <DialogDescription>
            Añade un negocio que hayas localizado por otra vía. Solo se guardan los datos que escribas aquí.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label htmlFor="manual-name">Nombre comercial *</Label>
            <Input id="manual-name" value={form.name} onChange={(e) => update({ name: e.target.value })} className="mt-1" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Sector</Label>
              <Select value={form.sector} onValueChange={(value) => update({ sector: value })}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SECTORS.map((sector) => (
                    <SelectItem key={sector.value} value={sector.value}>{sector.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Distrito</Label>
              <Select value={form.district} onValueChange={(value) => update({ district: value })}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DISTRICTS.map((district) => (
                    <SelectItem key={district.code} value={district.name}>{district.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="manual-address">Dirección</Label>
            <Input id="manual-address" value={form.address} onChange={(e) => update({ address: e.target.value })} className="mt-1" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="manual-web">Web</Label>
              <Input id="manual-web" value={form.website} onChange={(e) => update({ website: e.target.value })} placeholder="https://" className="mt-1" />
            </div>
            <div>
              <Label htmlFor="manual-phone">Teléfono</Label>
              <Input id="manual-phone" value={form.phone} onChange={(e) => update({ phone: e.target.value })} className="mt-1" />
            </div>
          </div>
          <div>
            <Label htmlFor="manual-notes">Notas</Label>
            <Textarea id="manual-notes" value={form.notes} onChange={(e) => update({ notes: e.target.value })} rows={3} className="mt-1" />
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            La ubicación se sitúa en el centro del distrito hasta que completes la dirección en la ficha.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving} className="bg-[#0B1F33] hover:bg-[#132E4A]">
              {saving ? "Guardando…" : "Añadir al CRM"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}