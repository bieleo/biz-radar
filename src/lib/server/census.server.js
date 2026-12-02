// Censo de locales en planta baja con actividad económica (Ajuntament de Barcelona,
// CC BY 4.0). Consulta al datastore CKAN del portal de datos abiertos.
import { DISTRICTS } from "@/lib/districts";
import { sectorByValue } from "@/lib/sectors";
import { dedupeKey } from "@/lib/format";
import { rankBusinesses } from "@/lib/search-priority";

const RESOURCE_ID = "38babeec-5c47-43d3-84e7-b13a4b89004f";
const SQL_ENDPOINT =
  "https://opendata-ajuntament.barcelona.cat/data/api/3/action/datastore_search_sql?sql=";
const SOURCE_LABEL = "Censo municipal (Ajuntament de Barcelona)";

const quote = (value) => `'${String(value).replace(/'/g, "''")}'`;

export function censusAvailable(sector) {
  const config = sectorByValue(sector);
  return Boolean(config?.census);
}

export async function searchCensus({ district, sector, limit }) {
  const config = sectorByValue(sector);
  if (!config?.census) {
    return {
      items: [],
      source: SOURCE_LABEL,
      source_url: "https://opendata-ajuntament.barcelona.cat/data/es/dataset/cens-locals-planta-baixa-act-economica",
      endpoint: "opendata-ajuntament.barcelona.cat",
      fetched_at: new Date().toISOString(),
      total_found: 0,
      district_center: null,
      note: "El censo municipal no distingue este sector con precisión. Usa OpenStreetMap para esta búsqueda.",
    };
  }

  const districtName = DISTRICTS.find((item) => item.name === district)?.name;
  const conditions = [`"Nom_Local" <> 'SN'`, `"Nom_Local" IS NOT NULL`];
  if (districtName) conditions.push(`"Nom_Districte" = ${quote(districtName)}`);
  if (config.census.activity) conditions.push(`"Nom_Activitat" = ${quote(config.census.activity)}`);
  if (config.census.group) conditions.push(`"Nom_Grup_Activitat" = ${quote(config.census.group)}`);

  const sql = `SELECT "Nom_Local","Nom_Activitat","Nom_Grup_Activitat","Nom_Via","Num_Policia_Inicial","Lletra_Inicial","Nom_Districte","Nom_Barri","Latitud","Longitud","ID_Global","Data_Revisio","Direccio_Unica" FROM "${RESOURCE_ID}" WHERE ${conditions.join(
    " AND ",
  )} LIMIT ${Math.min(2000, Math.max(limit * 3, 100))}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let payload;
  try {
    const response = await fetch(SQL_ENDPOINT + encodeURIComponent(sql), { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    payload = await response.json();
  } catch {
    clearTimeout(timer);
    throw Object.assign(new Error("El censo municipal no respondió. Vuelve a intentarlo en unos segundos."), {
      status: 502,
    });
  }

  const records = payload?.result?.records || [];
  const seen = new Set();
  const items = [];

  for (const record of records) {
    const lat = Number(record.Latitud);
    const lng = Number(record.Longitud);
    if (!record.Nom_Local || Number.isNaN(lat) || Number.isNaN(lng)) continue;

    const street = [record.Nom_Via, record.Num_Policia_Inicial, record.Lletra_Inicial]
      .filter(Boolean)
      .join(" ")
      .trim();
    const key = street ? dedupeKey(record.Nom_Local, street + ", Barcelona") : dedupeKey(record.Nom_Local, "") + "|" + lat.toFixed(5) + "," + lng.toFixed(5);
    if (seen.has(key)) continue;
    seen.add(key);

    const sourceDate = String(record.Data_Revisio || "").slice(0, 10);
    items.push({
      name: record.Nom_Local,
      sector,
      district: record.Nom_Districte || districtName || "",
      address: street ? `${street}, Barcelona` : "",
      website: "",
      phone: "",
      lat,
      lng,
      source: "censo_municipal",
      source_label: SOURCE_LABEL,
      source_date: sourceDate || new Date().toISOString().slice(0, 10),
      confidence: street ? 95 : 85,
      external_id: record.ID_Global || key,
      dedupe_key: key,
      activity: record.Nom_Activitat || record.Nom_Grup_Activitat || "",
      status: "nuevo",
      favorite: false,
    });
  }

  const ranked = rankBusinesses(items);

  return {
    items: ranked.slice(0, limit),
    truncated: records.length >= Math.min(2000, Math.max(limit * 3, 100)) || items.length > limit,
    source: SOURCE_LABEL,
    source_url: "https://opendata-ajuntament.barcelona.cat/data/es/dataset/cens-locals-planta-baixa-act-economica",
    endpoint: "opendata-ajuntament.barcelona.cat",
    fetched_at: new Date().toISOString(),
    total_found: items.length,
    district_center: districtName ? DISTRICTS.find((item) => item.name === districtName)?.center : null,
    note: items.length
      ? "El censo municipal no publica web ni teléfono: esos datos solo aparecen si los añades a mano o enriqueces con OpenStreetMap."
      : "El censo no devolvió locales con nombre para esa combinación.",
  };
}