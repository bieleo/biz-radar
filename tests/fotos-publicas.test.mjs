import test from "node:test";
import assert from "node:assert/strict";
import { fotoPublica } from "../local-stock-photos.js";
import { prepararImagenesWeb } from "../src/lib/oficina/imagenes-web.js";
import { exportarWeb, nuevaWeb } from "../src/lib/oficina/editor-web.js";
import { consultaFoto, temaFotoSolicitado, creditosFoto } from "../src/lib/oficina/fotos-fuentes.js";

const licencia = "https://creativecommons.org/licenses/by-sa/4.0/";
const origen = "https://commons.wikimedia.org/wiki/File:Salon.jpg";
const thumbnail = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Salon.jpg/640px-Salon.jpg";
const credito = { titulo:"Interior de salón", autor:"Fotógrafa & colegas", fuente:origen, licencia };
function pagina({ source = thumbnail, license = licencia, rights = "" } = {}) {
  return { ns:6, index:1, title:"File:Salon.jpg", imageinfo:[{
    mime:"image/jpeg", descriptionurl:origen, thumburl:source, thumbwidth:640, thumbheight:400,
    extmetadata:{ ObjectName:{value:"Interior de salón"}, Artist:{value:"<a>Fotógrafa &amp; colegas</a>"},
      LicenseUrl:{value:license}, Restrictions:{value:rights} },
  }] };
}

test("Commons recibe un tema genérico y devuelve original, autor y licencia", async () => {
  const calls = [];
  const foto = await fotoPublica({ sector:"peluqueria", formato:"portada" }, { fetchImpl:async (url, opts) => {
    calls.push(url.href);
    assert.equal(opts.redirect,"error");
    if (url.hostname === "commons.wikimedia.org") {
      assert.equal(url.searchParams.get("gsrsearch"),"hair salon interior filetype:bitmap -filetype:drawing");
      return Response.json({query:{pages:[pagina()]}});
    }
    assert.equal(url.href,thumbnail);
    return new Response(new Uint8Array(64),{headers:{"content-type":"image/jpeg"}});
  } });
  assert.equal(calls.length,2);
  assert.deepEqual(foto.credito,creditosFoto(credito));
});

test("descarta fotos sin licencia admitida, con restricciones o de otro host", async () => {
  const archivo = await fotoPublica({ sector:"peluqueria", formato:"portada", excluir:origen }, { fetchImpl:async url => {
    assert.equal(url.hostname,"commons.wikimedia.org");
    return Response.json({query:{pages:[
      pagina({license:"https://creativecommons.org/licenses/by-nc/4.0/"}),
      pagina({rights:"Personality rights"}),
      pagina({source:"https://another.test/wikipedia/commons/thumb/a/ab/c.jpg"}),
      pagina(),
    ]}});
  } });
  assert.equal(archivo,null);
  assert.equal(consultaFoto("desconocido","portada"),"");
  assert.equal(temaFotoSolicitado("Cliente privado\nFotos públicas: cerámica artesanal"),"cerámica artesanal");
  assert.equal(temaFotoSolicitado("Fotos públicas: example.com"),"");
  assert.equal(temaFotoSolicitado("Fotos públicas: Juan 123"),"");
});

test("prioriza las fotos públicas y genera solo huecos sin repetir la misma imagen", async () => {
  const foto = { datos:"data:image/webp;base64,UklGRXYZ", alt:"Salón", credito };
  const llamadas = [];
  const resultado = await prepararImagenesWeb("Crea web para la peluquería de mi cliente", undefined, {
    buscar:async ({sector,formato,tema,excluir}) => {
      assert.equal(sector,"peluqueria");
      assert.equal(tema,"");
      llamadas.push("buscar " + formato);
      if (formato === "galeria") assert.equal(excluir,origen);
      return foto; // Repeated record is not used for both slots.
    },
    estado:async () => ({disponible:true}),
    generar:async ({formato}) => { llamadas.push("generar " + formato); return { ...foto, credito:undefined, generada:true }; },
  });
  assert.deepEqual(llamadas,["buscar portada","buscar galeria","generar galeria"]);
  assert.equal(resultado.visual.portada.credito.fuente,origen);
  assert.ok(resultado.visual.galeria[0].generada);
  const html = exportarWeb({ ...nuevaWeb(), titulo:"Texto propio", visual:resultado.visual });
  assert.match(html,/Texto propio/);
  assert.match(html,/Fotógrafa &amp; colegas/);
  assert.ok(html.includes(licencia));
  assert.ok(html.includes(origen));
  assert.match(html,/optimizada y encuadrada/);
});

test("las fotos públicas se conservan cuando ComfyUI no está activo", async () => {
  const foto = { credito };
  const resultado = await prepararImagenesWeb("Quiero una web de cerámica\nFotos públicas: pottery wheel", undefined, {
    buscar:async ({tema,formato}) => {
      assert.equal(tema,"pottery wheel");
      return formato === "portada" ? foto : null;
    },
    estado:async () => ({disponible:false,mensaje:"ComfyUI apagado."}),
    generar:async () => assert.fail(),
  });
  assert.equal(resultado.visual.portada,foto);
  assert.match(resultado.aviso,/ComfyUI apagado/);
});
