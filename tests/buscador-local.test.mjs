import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ajustesSearxng, puertoSearxngLocal, servidorDockerLocal } from "../local-searxng-config.js";

test("la Oficina solo activa la instalación guiada con su marcador local", async t => {
  const root = await mkdtemp(join(tmpdir(), "biz-search-test-"));
  t.after(() => rm(root, { force:true, recursive:true }));
  assert.equal(puertoSearxngLocal(root), "");
  await mkdir(join(root,".biz-searxng"));
  await writeFile(join(root,".biz-searxng","port"),"12345\n");
  assert.equal(puertoSearxngLocal(root),"");
  await writeFile(join(root,".biz-searxng","port"),"8878\n");
  assert.equal(puertoSearxngLocal(root),"8878");
  assert.equal(puertoSearxngLocal(root,"8080"),"8080");
});

test("el instalador permite Docker Desktop de este PC, no TCP ni SSH remotos", () => {
  assert.ok(servidorDockerLocal("npipe:////./pipe/dockerDesktopLinuxEngine"));
  assert.ok(servidorDockerLocal("npipe:////./pipe/docker_engine"));
  assert.ok(servidorDockerLocal("unix:///var/run/docker.sock"));
  for (const host of ["tcp://192.168.1.2:2375","ssh://usuario@10.1.2.3","npipe:////equipo/pipe/docker_engine",""]) {
    assert.equal(servidorDockerLocal(host),false);
  }
});

test("SearXNG no queda expuesto fuera de loopback y su configuración permite JSON", async () => {
  const compose = await readFile(new URL("../searxng-compose.yml", import.meta.url),"utf8");
  assert.match(compose,/"127\.0\.0\.1:8878:8080"/);
  assert.match(compose,/docker\.io\/searxng\/searxng:/);
  assert.doesNotMatch(compose,/privileged|network_mode|docker\.sock/);
  const generado = ajustesSearxng("a".repeat(64));
  assert.match(generado,/public_instance: false/);
  assert.match(generado,/formats:\n    - html\n    - json/);
  assert.throws(()=>ajustesSearxng("placeholder"));
});

test("el diagnóstico no necesita Ollama ni datos del proyecto y aísla los fallos por fuente", async () => {
  const { revisarFuentes } = await import("../local-public-search.js");
  const llamados = [];
  const checks = await revisarFuentes({
    searxPort: "8878", signal: new AbortController().signal,
    fetchImpl: async (target, options) => {
      const url = new URL(target);
      llamados.push(url);
      assert.equal(options.credentials,"omit");
      assert.equal(options.redirect,"error");
      if (url.hostname === "overpass-api.de") return new Response(null,{status:503});
      if (url.hostname === "opendata-ajuntament.barcelona.cat") return Response.json({success:true});
      if (url.hostname === "es.wikipedia.org") return Response.json({query:{search:[]}});
      assert.equal(url.origin,"http://127.0.0.1:8878");
      return Response.json({results:[{ title:"Ejemplo" }]});
    },
  });
  assert.equal(llamados.length,4);
  assert.deepEqual(checks.map(f=>f.estado),["ok","error","ok","ok"]);
});

test("sin SearXNG no prueba puertos arbitrarios", async () => {
  const { revisarFuentes } = await import("../local-public-search.js");
  const checks = await revisarFuentes({ signal:new AbortController().signal, searxPort:"http://otra-red.test",
    fetchImpl:async url=>{assert.equal(new URL(url).protocol,"https:"); return new Response(null,{status:403});} });
  assert.equal(checks.at(-1).estado,"sin_configurar");
});
