import { readFileSync } from "node:fs";
import { join } from "node:path";
export const puertoBuscadorBizRadar = "8878";

export function puertoSearxngLocal(root, override) {
  if (override != null && override.trim()) return override.trim();
  try {
    return readFileSync(join(root, ".biz-searxng", "port"), "utf8").trim() === puertoBuscadorBizRadar ? puertoBuscadorBizRadar : "";
  } catch { return ""; }
}

export function servidorDockerLocal(endpoint) {
  return /^(?:npipe:\/\/\/{2}\.\/pipe\/(?:docker_engine|dockerDesktopLinuxEngine)|unix:\/\/\/[^\r\n]+\.sock)$/i.test(endpoint.trim());
}

export function ajustesSearxng(secreto) {
  if (!/^[a-f0-9]{64}$/.test(secreto)) throw new Error("No se pudo generar la clave local.");
  return [
    "use_default_settings: true",
    "server:",
    '  secret_key: "' + secreto + '"',
    "  limiter: false",
    "  public_instance: false",
    "  image_proxy: false",
    "search:",
    "  safe_search: 1",
    "  formats:",
    "    - html",
    "    - json",
    "",
  ].join("\n");
}
