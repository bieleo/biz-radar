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

export async function buscarFuentesPublicas(consulta, { fetchImpl, signal, searxPort }) {
  const hacer = (url, maxMs) => fetchImpl(url.href, {
    method: "GET", redirect: "error", credentials: "omit",
    headers: { Accept: "application/json", "User-Agent": "BizRadarLocal/1.0 (https://github.com/bieleo/biz-radar)" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(maxMs)]),
  }).then(jsonAcotado);
  let aviso = "";
  // Only a user-configured SearXNG instance on loopback; never use a public instance or a URL supplied in a prompt.
  if (/^[1-9]\d{0,4}$/.test(searxPort ?? "") && Number(searxPort) <= 65535) {
    signal.throwIfAborted();
    try {
      const url = new URL("http://127.0.0.1:" + searxPort + "/search");
      url.search = new URLSearchParams({ q: consulta, format: "json", language: "es", categories: "general", safesearch: "1" });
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
  const wiki = new URL(wikiUrl);
  wiki.search = new URLSearchParams({ action: "query", list: "search", srsearch: consulta, srnamespace: "0", srlimit: "5", format: "json" });
  signal.throwIfAborted();
  const data = await hacer(wiki, 6500);
  if (!Array.isArray(data?.query?.search)) throw new Error("Wikipedia devolvió una respuesta inesperada.");
  const fuentes = fuentesValidas(data.query.search.slice(0, 5).flatMap(r => Number.isSafeInteger(r?.pageid) && r.pageid > 0
    ? [{ titulo: r.title, url: "https://es.wikipedia.org/?curid=" + r.pageid }] : []));
  return { proveedor: "Wikipedia", fuentes, aviso };
}
