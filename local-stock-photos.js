import { consultaFoto, creditosFoto } from "./src/lib/oficina/fotos-fuentes.js";

const commons = "https://commons.wikimedia.org/w/api.php";
const headers = { "User-Agent": "BizRadar/1.0 (borradores locales con atribución; https://github.com/bieleo/biz-radar)" };
const capBytes = 2 * 1024 * 1024;
const tipos = new Set(["image/jpeg", "image/png", "image/webp"]);

function textoSeguro(value) {
  return typeof value === "string" ? value.replace(/<[^>]*>/g, " ")
    .replace(/&(amp|quot|apos|nbsp|lt|gt|#39);/g, (entity) => ({
      "&amp;": "&", "&quot;": '"', "&apos;": "'", "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&#39;": "'",
    })[entity]).replace(/\s+/g," ").trim().slice(0, 260) : "";
}
async function bytes(res, cap) {
  if (!res.ok || !res.body || Number(res.headers.get("content-length")) > cap) throw new Error("Respuesta de Wikimedia no disponible.");
  const chunks = [];
  let total = 0;
  const reader = res.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks,total);
      total += value.byteLength;
      if (total > cap) throw new Error("Respuesta de Wikimedia demasiado grande.");
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
}
function candidato(page, formato, excluir) {
  const img = page?.imageinfo?.[0];
  const m = img?.extmetadata;
  if (page?.ns !== 6 || !tipos.has(img?.mime) || !m ||
      textoSeguro(m.Restrictions?.value) || !Number.isInteger(img.thumbwidth) || !Number.isInteger(img.thumbheight) || img.thumbwidth < 560 || img.thumbheight < 350 ||
      (formato === "portada" && !(img.thumbwidth / img.thumbheight >= 1.15))) return null;
  const autor = textoSeguro(m.Attribution?.value || m.Artist?.value);
  if (!autor || /^(unknown|anonymous|desconocido|anónimo|see below|multiple authors)$/i.test(autor)) return null;
  const credito = creditosFoto({
    titulo: textoSeguro(m.ObjectName?.value) || textoSeguro(page.title?.replace(/^File:/, "")),
    fuente: img.descriptionurl,
    licencia: typeof m.LicenseUrl?.value === "string" ? m.LicenseUrl.value.replace(/^\/\//, "https://").replace(/^http:/, "https:") : "",
    autor,
  });
  if (!credito || excluir === credito.fuente || /\b(?:portrait|selfie|logo|license plate|passport)\b/i.test(credito.titulo)) return null;
  try {
    const url = new URL(img.thumburl);
    if (!["https://upload.wikimedia.org","https://thumb.wikimedia.org"].includes(url.origin) ||
        url.username || url.password || !/^\/wikipedia\/commons\/thumb\/[a-f0-9]\/[a-f0-9]{2}\//.test(url.pathname)) return null;
    url.search = "";
    url.hash = "";
    return { credito, url, mime: img.mime };
  } catch { return null; }
}

export async function fotoPublica({ sector, formato, tema, excluir = "" }, { fetchImpl = fetch, signal } = {}) {
  const consulta = consultaFoto(sector, formato, tema);
  if (!consulta) return null;
  const tiempo = AbortSignal.any([AbortSignal.timeout(8500), ...(signal ? [signal] : [])]);
  const url = new URL(commons);
  url.search = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", generator: "search",
    gsrsearch: consulta + " filetype:bitmap -filetype:drawing", gsrnamespace: "6", gsrlimit: "9",
    prop: "imageinfo", iiprop: "url|mime|size|extmetadata", iiurlwidth: "640",
    iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|ObjectName|Attribution|Restrictions",
  });
  const opciones = { signal: tiempo, redirect: "error", headers };
  const doc = JSON.parse((await bytes(await fetchImpl(url, opciones), 550_000)).toString("utf8"));
  const paginas = doc?.query?.pages;
  if (!Array.isArray(paginas)) return null;
  const lista = [...paginas].sort((a,b) => (a?.index ?? 100) - (b?.index ?? 100))
    .map(p => candidato(p, formato, excluir)).filter(Boolean);
  for (const foto of lista.slice(0, 2)) {
    try {
      const res = await fetchImpl(foto.url, opciones);
      const mime = res.headers.get("content-type")?.split(";")[0];
      if (!tipos.has(mime) || mime !== foto.mime) continue;
      const imagen = await bytes(res, capBytes);
      if (imagen.length < 24) continue;
      return { credito: foto.credito, mime, datos: imagen.toString("base64") };
    } catch (e) { if (tiempo.aborted) throw e; }
  }
  return null;
}
