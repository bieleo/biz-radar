import test from "node:test";
import assert from "node:assert/strict";
import { herramientas, recorteImagen } from "../src/lib/oficina/herramientas.js";

const ids = ["analista","automatizaciones","buscador","calidad","comercial","crm","imagenes","interfaz","legal","plataforma","publicidad","video","webs"];
test("cada especialista dispone de una herramienta concreta", () => {
  assert.deepEqual(Object.keys(herramientas).sort(), ids);
  for (const id of ids) assert.equal(typeof herramientas[id].ejecutar, "function");
});
test("el CRM no devuelve contactos privados y el Radar solo ejecuta la búsqueda pedida", async () => {
  const local = { total: 40, items: [{name:"Salón B", status:"nuevo", email:"privado@example.com"}, { name:"Otro" }] };
  const crm = await herramientas.crm.ejecutar({filtro:"salón"}, { crm: async()=>local });
  assert.match(crm.join(" "), /Salón B.*nuevo/);
  assert.doesNotMatch(crm.join(" "), /privado|Otro/);
  const radar = await herramientas.buscador.ejecutar({sector:"peluquerias",distrito:"Eixample",fuente:"todas"}, {
    buscar: async q => {
      assert.deepEqual(q,{sector:"peluquerias",district:"Eixample",limit:10,source:"todas"});
      return {items:[{name:"Prueba", source_label:"Censo", email:"privado@example.com"}]};
    },
  });
  assert.match(radar.join(" "),/Prueba.*Censo.*web no registrada/);
  assert.doesNotMatch(radar.join(" "), /privado/);
});
test("presupuesto, publicidad y análisis calculan totales sin inventar resultados", () => {
  assert.match(herramientas.comercial.ejecutar({alta:"790",mensual:"99",meses:"12"}).at(2),/1978/);
  assert.match(herramientas.publicidad.ejecutar({presupuesto:"10",dias:"3",objetivo:"2"})[0],/3,33.*1 días/);
  assert.match(herramientas.analista.ejecutar({impresiones:"0",clics:"0",resultados:"0",gasto:"0"})[0],/no calculable/);
  assert.throws(()=>herramientas.analista.ejecutar({impresiones:"1",clics:"5",resultados:"0",gasto:"0"}));
});
test("imágenes, vídeo y citas usan formatos y límites reproducibles", () => {
  assert.deepEqual(recorteImagen(1920,1080,"9:16"),{ancho:603,alto:1072});
  assert.equal(herramientas.video.ejecutar({segundos:"15",escenas:"3",cierre:"3"}).at(-1),"Cierre: 12–15 s.");
  const pedido={inicio:"10:00",duracion:"30",ocupada:"10:15",fin:"10:45"};
  assert.match(herramientas.automatizaciones.ejecutar(pedido)[0],/Hay solapamiento/);
  assert.match(herramientas.automatizaciones.ejecutar({...pedido,ocupada:"10:30"})[0],/No se solapan/);
});
test("el diagnóstico y la revisión distinguen capacidades verificadas y simuladas", async () => {
  assert.match((await herramientas.plataforma.ejecutar({}, { motor:async()=>"local" }))[0],/Modelo verificado: local/);
  assert.throws(()=>herramientas.webs.ejecutar({}, {web:()=>null}),/Primero guarda/);
  const ctx={web:()=>({titulo:"Salón",intro:"",boton:"Reserva",enlace:"",secciones:[{nombre:"Servicios",texto:""}]})};
  for (const id of ["calidad","webs","interfaz"]) assert.match(herramientas[id].ejecutar({},ctx).join(" "),/Botón sin un enlace HTTPS válido/);
  assert.match(herramientas.legal.ejecutar({caso:"citas"}).at(-1),/no una revisión jurídica/);
});
