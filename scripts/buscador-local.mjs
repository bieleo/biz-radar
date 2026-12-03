import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as pausa } from "node:timers/promises";
import { ajustesSearxng, puertoBuscadorBizRadar, servidorDockerLocal } from "../local-searxng-config.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const dir = join(root, ".biz-searxng");
const marker = join(dir, "port");
const compose = ["compose", "--project-directory", root, "-f", join(root, "searxng-compose.yml")];

function consultarDocker(args) {
  return execFileSync("docker", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000 }).trim();
}
function validarDocker() {
  let endpoint;
  try {
    if (process.env.DOCKER_HOST) endpoint = process.env.DOCKER_HOST;
    else endpoint = consultarDocker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"]);
  } catch {
    throw new Error("No encuentro Docker. Instala y abre Docker Desktop en modo Linux y vuelve a intentar.");
  }
  if ((process.env.DOCKER_HOST && process.env.DOCKER_CONTEXT) || !servidorDockerLocal(endpoint)) {
    throw new Error("El contexto de Docker no es local. Selecciona Docker Desktop local; no se ha iniciado ningún contenedor.");
  }
  let info;
  try {
    info = consultarDocker(["version", "--format", "{{.Server.Os}} {{.Server.Version}}"]);
  } catch {
    throw new Error("Docker Desktop no responde. Ábrelo y espera a que el motor termine de arrancar.");
  }
  const [os, version] = info.split(/\s+/);
  if (os !== "linux") throw new Error("Cambia Docker Desktop a contenedores Linux.");
  if (!(Number(version?.split(".")[0]) >= 28)) throw new Error("Actualiza Docker Desktop: hace falta Docker Engine 28 o posterior.");
}

function dockerCompose(...args) {
  const result = spawnSync("docker", [...compose, ...args], { cwd: root, stdio: "inherit", timeout: 300000 });
  if (result.status !== 0) throw new Error("Docker no pudo aplicar el cambio. Revisa el aviso anterior y si el puerto 8878 está libre.");
}

async function probarBuscador() {
  const url = new URL("http://127.0.0.1:" + puertoBuscadorBizRadar + "/search");
  url.search = new URLSearchParams({ q: "Barcelona", format: "json", language: "es", categories: "general", safesearch: "1" });
  for (let i = 0; i < 10; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: "error", headers: { Accept: "application/json" } });
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data?.results)) return data.results.length;
      }
    } catch { /* Wait for the local container to become available. */ }
    await pausa(1000);
  }
  throw new Error("SearXNG no respondió en el puerto local 8878. Comprueba Docker con: npm.cmd run buscador:estado");
}

async function main() {
  const accion = process.argv[2] ?? "activar";
  if (!["activar", "estado", "parar"].includes(accion)) throw new Error("Usa activar, estado o parar.");
  validarDocker();
  if (accion === "estado") { dockerCompose("ps", "--all", "buscador"); return; }
  if (accion === "parar") {
    dockerCompose("stop", "buscador");
    try { await unlink(marker); } catch (e) { if (e.code !== "ENOENT") throw e; }
    console.log("Buscador parado. Reinicia Biz Radar para volver a usar solo Wikipedia.");
    return;
  }
  const config = join(dir, "config");
  await mkdir(config, { recursive: true, mode: 0o700 });
  try {
    await writeFile(join(config, "settings.yml"), ajustesSearxng(randomBytes(32).toString("hex")), { flag: "wx", mode: 0o600 });
  } catch (e) { if (e.code !== "EEXIST") throw e; }
  dockerCompose("up", "-d", "buscador");
  const resultados = await probarBuscador();
  if (!resultados) console.log("SearXNG responde, pero la prueba no encontró resultados. Biz Radar probará Wikipedia si ocurre durante un encargo.");
  await writeFile(marker, puertoBuscadorBizRadar + "\n", { mode: 0o600 });
  console.log("SearXNG conectado en este PC. Cierra y vuelve a abrir Biz Radar para activarlo.");
}

main().catch(e => { console.error(e.message); process.exitCode = 1; });
