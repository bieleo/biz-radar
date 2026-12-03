import test from "node:test";
import assert from "node:assert/strict";
import { claveMemoria, contextoMemoria, crearCuaderno, guardarNota, leerMemoria, quitarNota, vacia } from "../src/lib/oficina/memoria-equipo.js";
import { ejecutarEncargo } from "../src/components/oficina/encargos.js";

const plan = [{agente:"webs",encargo:"Preparar página"},{agente:"calidad",encargo:"Revisar página"}];
test("cada negocio solo reutiliza su cuaderno y no el general u otro cliente", () => {
  let data=crearCuaderno(crearCuaderno(vacia(),"salon-a","Salón A"),"salon-b","Salón B");
  for (const [id,texto] of [["salon-a","La manicura va en la portada."],["salon-b","El horario de invierno cambia."],["equipo","Revisar contraste."]]) {
    data=guardarNota(data,id,{id:"1",texto,origen:"Prueba",fecha:1});
  }
  const store=new Map([[claveMemoria,JSON.stringify(data)]]);
  const m=contextoMemoria(leerMemoria({getItem:k=>store.get(k)}),"salon-a","Prepara una web de manicura");
  assert.match(m,/manicura/);
  assert.doesNotMatch(m,/invierno|contraste|Salón B/);
  assert.equal(contextoMemoria(data,"", "oficina"),"");
  assert.equal(contextoMemoria(data,"desaparecido","oficina"),"");
});
test("prioriza las notas pertinentes y no devuelve notas eliminadas ni antiguas sin corregir", () => {
  let x=vacia();
  for(let i=0;i<8;i++) x=guardarNota(x,"equipo",{id:String(i),origen:"Usuario",texto:i===0?"Manicura: aclarar precio.":"Nota general "+i,fecha:i});
  assert.equal(JSON.parse(contextoMemoria(x,"equipo","Manicura")).notas[0].texto,"Manicura: aclarar precio.");
  assert.equal(JSON.parse(contextoMemoria(x,"equipo","Manicura")).notas.length,5);
  x=guardarNota(x,"equipo",{id:"0",origen:"Usuario",texto:"Manicura: precio por confirmar.",fecha:10});
  assert.doesNotMatch(contextoMemoria(x,"equipo","Manicura"),/aclarar/);
  x=quitarNota(x,"equipo","0");
  assert.doesNotMatch(contextoMemoria(x,"equipo","Manicura"),/precio/);
});
test("la Oficina pasa la memoria al coordinador y las entregas previas al siguiente agente", async () => {
  const calls=[];
  let final;
  await ejecutarEncargo({objetivo:"Prepara página",tareas:[]},{
    memoria:"Nota aprobada para el salón",
    solicitar:async (action,payload)=>{
      calls.push({action,payload});
      return action==="plan"?{tareas:plan}:{entrega:payload.agente==="webs"?"Borrador de web":"Revisión completa"};
    },
    registrar:job=>{final=job;},actividad(){},agentes:new Set(["webs","calidad"]),signal:new AbortController().signal,preferencias:()=>"",
  });
  assert.equal(final.estado,"completo");
  assert.equal(calls.length,3);
  assert.ok(calls.every(c=>c.payload.memoria==="Nota aprobada para el salón"));
  assert.match(calls[2].payload.contexto,/webs\nBorrador de web/);
});
