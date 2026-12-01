// Guardas de seguridad para cualquier URL introducida por el usuario:
// solo http/https públicos, sin IPs privadas, sin puertos raros.

const BLOCKED_HOSTS = /^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i;
const PRIVATE_IP =
  /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

export function isSafeUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTS.test(host)) return false;
  if (PRIVATE_IP.test(host)) return false;
  if (host === "::1" || host.startsWith("[::1]")) return false;
  if (/^\[?f[cd][0-9a-f]{2}:/i.test(host)) return false;
  const port = url.port;
  if (port && port !== "80" && port !== "443") return false;
  if (!host.includes(".") && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
  return true;
}

function parseRobots(text) {
  const groups = [];
  let current = null;
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    const [rawKey, ...rest] = line.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "disallow" || key === "allow") && current) {
      current.rules.push({ allow: key === "allow", path: value });
    }
  }
  return groups;
}

export async function robotsAllows(url) {
  const target = new URL(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${target.origin}/robots.txt`, {
      headers: { "User-Agent": "RadarIA-Barcelona/1.0" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return { allowed: true, reason: "Sin robots.txt publicado." };
    const groups = parseRobots(await response.text());
    const relevant = groups.filter(
      (g) => g.agents.some((a) => a === "*" || a.includes("radaria")) || g.agents.includes("*"),
    );
    if (!relevant.length) return { allowed: true, reason: "robots.txt no aplica a este rastreador." };
    let decision = { allowed: true, length: -1 };
    for (const group of relevant) {
      for (const rule of group.rules) {
        if (!rule.path) continue;
        if (target.pathname.startsWith(rule.path) && rule.path.length > decision.length) {
          decision = { allowed: rule.allow, length: rule.path.length };
        }
      }
    }
    return {
      allowed: decision.allowed,
      reason: decision.allowed ? "Permitido por robots.txt." : "robots.txt no permite esta ruta.",
    };
  } catch {
    clearTimeout(timer);
    return { allowed: true, reason: "No se pudo leer robots.txt." };
  }
}

export async function fetchSite(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "RadarIA-Barcelona/1.0 (análisis de señales web)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);
    const contentType = response.headers.get("content-type") || "";
    const finalUrl = response.url || url;
    if (!isSafeUrl(finalUrl)) {
      return { ok: false, status: response.status, finalUrl, error: "La web redirige a una dirección no permitida." };
    }
    if (!contentType.includes("html") && contentType !== "") {
      return { ok: false, status: response.status, finalUrl, error: `El contenido no es HTML (${contentType}).` };
    }
    const html = await response.text();
    return { ok: response.ok, status: response.status, finalUrl, html: html.slice(0, 400000) };
  } catch (error) {
    clearTimeout(timer);
    return { ok: false, status: 0, finalUrl: url, error: "No se pudo cargar la web del negocio." };
  }
}