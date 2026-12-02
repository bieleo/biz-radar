import { BARCELONA_BBOX, DISTRICTS, districtForPoint, districtByName } from "@/lib/districts";
import { sectorByValue } from "@/lib/sectors";
import { dedupeKey } from "@/lib/format";
import { rankBusinesses, publicEmail } from "@/lib/search-priority";

// Se lanzan todos a la vez y gana el primero que responde bien: los servidores
// públicos de Overpass tienen colas muy variables.
const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const SOURCE_LABEL = "OpenStreetMap (Overpass)";

function selectorFor([key, value]) {
  if (key.includes("~")) {
    const [k, term] = key.split("~");
    return `["${k}"~"${term}",i]`;
  }
  return value === "true" ? `["${key}"]` : `["${key}"="${value}"]`;
}

function buildQuery(sector, bbox, limit) {
  const [s, w, n, e] = bbox;
  const box = `${s},${w},${n},${e}`;
  const parts = sector.osm.map((filter) => `  nwr${selectorFor(filter)}["name"](${box});`);
  return `[out:json][timeout:25];\n(\n${parts.join("\n")}\n);\nout center ${Math.min(3000, Math.max(240, limit * 5))};`;
}

async function runQuery(query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  const attempts = ENDPOINTS.map(async (endpoint) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "RadarIA-Barcelona/1.0 (radar de negocios)",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${new URL(endpoint).host}: ${response.status}`);
    const payload = await response.json();
    return { elements: Array.isArray(payload.elements) ? payload.elements : [], endpoint };
  });

  try {
    const winner = await Promise.any(attempts);
    clearTimeout(timer);
    controller.abort();
    return winner;
  } catch {
    clearTimeout(timer);
    throw Object.assign(
      new Error("Los servidores de OpenStreetMap no respondieron a tiempo. Vuelve a intentarlo en unos segundos."),
      { status: 502 },
    );
  }
}

function cleanPhone(value) {
  return String(value || "")
    .split(";")[0]
    .trim();
}

function confidenceOf(tags, website, phone, address, email) {
  let score = 35;
  if (address) score += 20;
  if (website) score += 20;
  if (phone) score += 15;
  if (email) score += 10;
  if (tags.opening_hours) score += 10;
  return Math.min(100, score);
}

function normalizeElement(element, sectorValue, today) {
  const tags = element.tags || {};
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  const name = (tags.name || "").trim();
  if (!name || typeof lat !== "number" || typeof lng !== "number") return null;

  const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
  const address = [street, tags["addr:postcode"], tags["addr:city"]].filter(Boolean).join(", ");
  const website = (tags.website || tags["contact:website"] || "").trim();
  const phone = cleanPhone(tags.phone || tags["contact:phone"]);
  const email = publicEmail(tags["contact:email"]) || publicEmail(tags.email);
  const district = districtForPoint(lat, lng);

  return {
    name,
    sector: sectorValue,
    district: district?.name || "",
    address,
    website,
    phone,
    email,
    lat,
    lng,
    source: "openstreetmap",
    source_label: SOURCE_LABEL,
    source_date: today,
    confidence: confidenceOf(tags, website, phone, address, email),
    external_id: `${element.type}/${element.id}`,
    dedupe_key: address ? dedupeKey(name, address) : dedupeKey(name, "") + "|" + lat.toFixed(5) + "," + lng.toFixed(5),
    status: "nuevo",
    favorite: false,
  };
}

export async function searchOverpass({ district, sector, limit }) {
  const sectorConfig = sectorByValue(sector);
  if (!sectorConfig) {
    throw Object.assign(new Error("Sector no válido."), { status: 400 });
  }

  const districtConfig = district === "todas" ? null : districtByName(district);
  const bbox = districtConfig ? districtConfig.bbox : BARCELONA_BBOX;
  const today = new Date().toISOString().slice(0, 10);
  const query = buildQuery(sectorConfig, bbox, limit);
  const { elements, endpoint } = await runQuery(query);

  const seen = new Set();
  const items = [];
  for (const element of elements) {
    const item = normalizeElement(element, sector, today);
    if (!item) continue;
    if (districtConfig && item.district !== districtConfig.name) continue;
    if (!districtConfig && !item.district) continue;
    if (seen.has(item.dedupe_key)) continue;
    seen.add(item.dedupe_key);
    items.push(item);
  }

  const ranked = rankBusinesses(items);

  return {
    items: ranked.slice(0, limit),
    truncated: elements.length >= Math.min(3000, Math.max(240, limit * 5)) || items.length > limit,
    source: SOURCE_LABEL,
    source_url: "https://www.openstreetmap.org/copyright",
    endpoint: new URL(endpoint).host,
    fetched_at: new Date().toISOString(),
    total_found: items.length,
    bbox,
    district_center: districtConfig?.center || null,
    districts: DISTRICTS.map((d) => ({ code: d.code, name: d.name })),
    note:
      items.length === 0
        ? "La consulta se completó pero no devolvió negocios con nombre y coordenadas para ese sector y distrito."
        : null,
  };
}