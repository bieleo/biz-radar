// Búsqueda conjunta: lanza OpenStreetMap y el censo municipal a la vez y fusiona
// los resultados por nombre normalizado, sin inventar campos que la fuente no trae.
import { searchOverpass } from "@/lib/server/overpass.server";
import { searchCensus, censusAvailable } from "@/lib/server/census.server";

const SOURCE_LABEL = "Todas las fuentes";

const keyOf = (item) =>
  String(item.name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export async function searchAllSources({ district, sector, limit }) {
  const [osmResult, censusResult] = await Promise.allSettled([
    searchOverpass({ district, sector, limit }),
    searchCensus({ district, sector, limit }),
  ]);

  const osmOk = osmResult.status === "fulfilled";
  const censusOk = censusResult.status === "fulfilled";
  if (!osmOk && !censusOk) throw osmResult.reason || censusResult.reason;

  const osm = osmOk ? osmResult.value : null;
  const census = censusOk ? censusResult.value : null;

  const merged = new Map();
  const absorb = (item, label) => {
    const key = keyOf(item);
    if (!key) return;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...item, matched_in: [label] });
      return;
    }
    if (!existing.address && item.address) existing.address = item.address;
    if (!existing.phone && item.phone) existing.phone = item.phone;
    if (!existing.website && item.website) existing.website = item.website;
    existing.confidence = Math.max(existing.confidence || 0, item.confidence || 0);
    existing.matched_in = [...new Set([...existing.matched_in, label])];
  };

  for (const item of osm?.items || []) absorb(item, "OpenStreetMap");
  for (const item of census?.items || []) absorb(item, "Censo municipal");

  const items = [...merged.values()]
    .map((item) => ({
      ...item,
      source_label:
        item.matched_in.length > 1 ? "OpenStreetMap + Censo municipal" : item.source_label,
    }))
    .sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name, "es"))
    .slice(0, limit);

  const missing = [];
  if (!osmOk) missing.push("OpenStreetMap");
  if (!censusOk) missing.push("censo municipal");

  let note = null;
  if (items.length === 0) {
    note = "Ninguna de las fuentes consultadas devolvió negocios con nombre y coordenadas para esa combinación.";
  } else if (missing.length) {
    note = `Se fusionaron los resultados disponibles: ${missing.join(" y ")} no respondió en esta consulta.`;
  } else if (!censusAvailable(sector)) {
    note = "El censo municipal no cubre este sector, así que los resultados vienen solo de OpenStreetMap.";
  }

  return {
    items,
    source: SOURCE_LABEL,
    endpoint: null,
    fetched_at: new Date().toISOString(),
    total_found: merged.size,
    district_center: osm?.district_center || census?.district_center || null,
    sources: [
      { name: "OpenStreetMap", count: osm?.items?.length || 0, ok: osmOk },
      { name: "Censo municipal", count: census?.items?.length || 0, ok: censusOk },
    ],
    note,
  };
}