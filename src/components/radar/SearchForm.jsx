import { Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DISTRICTS } from "@/lib/districts";
import { SECTORS, hasCensus } from "@/lib/sectors";

const SOURCES = [
  { value: "todas", label: "Todas las fuentes" },
  { value: "osm", label: "OpenStreetMap" },
  { value: "censo", label: "Censo municipal" },
];

const NOTES = {
  todas:
    "Consulta simultánea a OpenStreetMap y al censo municipal del Ajuntament. Para restaurantes se consulta también el directorio municipal. Se priorizan indicios de oportunidad; el límite no garantiza cobertura completa.",
  censo:
    "Censo de locales con actividad del Ajuntament de Barcelona (CC BY 4.0). No publica web ni teléfono: esos datos solo constan si los añades a mano.",
  osm: "Consulta real a OpenStreetMap (Overpass) con servidores de respaldo. No se usan APIs de pago y no se generan negocios de ejemplo.",
};

export function SearchForm({ filters, onChange, onSubmit, loading }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="panel p-5 sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.05fr_1fr_1fr_0.6fr]">
        <label className="block">
          <span className="field-label">Fuente</span>
          <Select value={filters.source} onValueChange={(value) => onChange({ source: value })}>
            <SelectTrigger className="mt-2 h-12 bg-white text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCES.map((source) => (
                <SelectItem key={source.value} value={source.value}>
                  {source.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="block">
          <span className="field-label">Distrito</span>
          <Select value={filters.district} onValueChange={(value) => onChange({ district: value })}>
            <SelectTrigger className="mt-2 h-12 bg-white text-sm">
              <SelectValue>{filters.district === "todas" ? "Toda Barcelona" : filters.district}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Toda Barcelona</SelectItem>
              {DISTRICTS.map((district) => (
                <SelectItem key={district.code} value={district.name}>
                  {district.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="block">
          <span className="field-label">Sector</span>
          <Select value={filters.sector} onValueChange={(value) => onChange({ sector: value })}>
            <SelectTrigger className="mt-2 h-12 bg-white text-sm">
              <SelectValue>{SECTORS.find(s => s.value === filters.sector)?.label || "Elige sector"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {SECTORS.map((sector) => (
                <SelectItem
                  key={sector.value}
                  value={sector.value}
                  disabled={filters.source === "censo" && !hasCensus(sector.value)}
                >
                  {sector.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="block">
          <span className="field-label">Resultados</span>
          <Select
            value={String(filters.limit)}
            onValueChange={(value) => onChange({ limit: Number(value) })}
          >
            <SelectTrigger className="mt-2 h-12 bg-white text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 25, 50, 100, 250, 500].map((limit) => (
                <SelectItem key={limit} value={String(limit)}>
                  {limit}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="mt-4 h-12 w-full bg-[#0B1F33] text-base hover:bg-[#132E4A]"
      >
        {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Search className="mr-2 h-5 w-5" />}
        Buscar negocios
      </Button>

      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{NOTES[filters.source]}</p>
    </form>
  );
}