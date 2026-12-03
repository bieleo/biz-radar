import { fuentesValidas } from "./src/lib/oficina/consulta-publica.js";

const wikiUrl = "https://es.wikipedia.org/w/api.php";
const maxBytes = 512 * 1024;

async function jsonAcotado(response) {
  if (!response.ok || !response.body) throw new Error("Fuente no disponible.");
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body.cancel();
    throw new Error("Respuesta demasiado grande.");
  }
  const reader = response.body.getReader();
  const dec = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error("Respuesta demasiado grande.");
      }
      text += dec.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(text + dec.decode());
}

const puertoValido = p => /^[1-9]\d{0,4}$/.test(p ?? "") && Number(p) <= 65535;
function urlSearxng(port, consulta) {
  const url = new URL("http://127.0.0.1:" + port + "/search");
  url.search = new URLSearchParams({ q: consulta, format: "json", language: "es", categories: "general", safesearch: "1" });
  return url;
}
function urlWikipedia(consulta) {
  const url = new URL(wikiUrl);
  url.search = new URLSearchParams({ action: "query", list: "search", srsearch: consulta, srnamespace: "0", srlimit: "5", format: "json" });
  return url;
}
function lectorPublico(fetchImpl, signal) {
  return (url, maxMs) => fetchImpl(url.href, {
    method: "GET", redirect: "error", credentials: "omit",
    headers: { Accept: "application/json", "User-Agent": "BizRadarLocal/1.0 (https://github.com/bieleo/biz-radar)" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(maxMs)]),
  }).then(jsonAcotado);
}

export async function buscarFuentesPublicas(consulta, { fetchImpl, signal, searxPort }) {
  const hacer = lectorPublico(fetchImpl, signal);
  let aviso = "";
  // Only a user-configured SearXNG instance on loopback; never use a public instance or a URL supplied in a prompt.
  if (puertoValido(searxPort)) {
    signal.throwIfAborted();
    try {
      const url = urlSearxng(searxPort, consulta);
      const data = await hacer(url, 4500);
      if (!Array.isArray(data?.results)) throw new Error("Respuesta inesperada.");
      const fuentes = fuentesValidas(data.results.slice(0, 20).map(r => ({ titulo: r?.title, url: r?.url })));
      if (fuentes.length) return { proveedor: "SearXNG", fuentes, aviso };
      aviso = "El buscador local no devolvió enlaces utilizables. Se probó Wikipedia.";
    } catch {
      signal.throwIfAborted();
      aviso = "No respondió el buscador local. Se probó Wikipedia.";
    }
  }
  const wiki = urlWikipedia(consulta);
  signal.throwIfAborted();
  const data = await hacer(wiki, 6500);
  if (!Array.isArray(data?.query?.search)) throw new Error("Wikipedia devolvió una respuesta inesperada.");
  const fuentes = fuentesValidas(data.query.search.slice(0, 5).flatMap(r => Number.isSafeInteger(r?.pageid) && r.pageid > 0
    ? [{ titulo: r.title, url: "https://es.wikipedia.org/?curid=" + r.pageid }] : []));
  return { proveedor: "Wikipedia", fuentes, aviso };
}

export async function revisarFuentes({ fetchImpl, signal, searxPort }) {
  const leer = lectorPublico(fetchImpl, signal);
  const censo = new URL("https://opendata-ajuntament.barcelona.cat/data/api/3/action/datastore_search");
  censo.search = new URLSearchParams({ resource_id: "38babeec-5c47-43d3-84e7-b13a4b89004f", limit: "0" });

  async function probar(nombre, fn) {
    try { return { nombre, estado: "ok", detalle: await fn() }; }
    catch { return { nombre, estado: "error", detalle: "No verificable desde este PC en esta prueba." }; }
  }
  return Promise.all([
    probar("Wikipedia", async () => {
      const r = await leer(urlWikipedia("Barcelona"), 5000);
      if (!Array.isArray(r?.query?.search)) throw new Error();
      return "La API pública responde.";
    }),
    probar("OpenStreetMap (Overpass)", async () => {
      const r = await fetchImpl("https://overpass-api.de/api/status", {
        method: "GET", credentials: "omit", redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      });
      if (r.body) await r.body.cancel();
      if (!r.ok) throw new Error();
      return "Responde el servidor de referencia; no se ha probado la búsqueda de un negocio.";
    }),
    probar("Censo municipal de Barcelona", async () => {
      const r = await leer(censo, 5000);
      if (r?.success !== true) throw new Error();
      return "Responde el recurso de datos abiertos.";
    }),
    puertoValido(searxPort) ? probar("SearXNG local", async () => {
      const r = await leer(urlSearxng(searxPort, "Barcelona"), 5000);
      if (!Array.isArray(r?.results)) throw new Error();
      return r.results.length ? "Responde y devuelve resultados." : "Responde, pero no devolvió resultados en esta prueba.";
    }) : Promise.resolve({ nombre: "SearXNG local", estado: "sin_configurar", detalle: "Actívalo con Activar-Buscador.cmd y reinicia Biz Radar." }),
  ]);
}
