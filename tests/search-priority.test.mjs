import test from "node:test";
import assert from "node:assert/strict";
import { preliminary, rankBusinesses, mergeBusinesses, publicEmail } from "../src/lib/search-priority.js";
test("prioriza web no registrada pero no considera censo prueba de ausencia",()=>{
 const web={name:"A",website:"https://example.org"}, osm={name:"B",source:"openstreetmap"}, census={name:"C",source:"censo_municipal"};
 assert.deepEqual(rankBusinesses([web,census,osm]).map(x=>x.name),["B","C","A"]);
 assert.ok(preliminary(census).reason.includes("comprobar"));
});
test("no elimina sucursales y fusiona coincidencias geográficas",()=>{
 const a={name:"Cadena",lat:41.4,lng:2.15,source:"openstreetmap",external_id:"a",address:"Gran 12"};
 const b={...a,source:"censo_municipal",external_id:"b",lat:41.4001,phone:"123"};
 const c={...a,external_id:"c",address:"Gran 14",lat:41.4002};
 const result=mergeBusinesses([["OpenStreetMap",[a,c]],["Censo municipal",[b]]]);
 assert.equal(result.length,2);assert.equal(result.find(x=>x.external_id==="a").phone,"123");
});

test("email publicado válido se conserva y desempata sin cambiar la prioridad",()=> {
  assert.equal(publicEmail("bad; info@example.org"),"info@example.org");
  assert.equal(publicEmail("bad@example.org?subject=spam"),"");
  const a={name:"A",source:"openstreetmap",external_id:"a",lat:41.4,lng:2.15};
  const b={...a,source:"censo_municipal",external_id:"b",email:"info@example.org"};
  assert.equal(mergeBusinesses([["OpenStreetMap",[a]],["Censo municipal",[b]]])[0].email,b.email);
  assert.equal(rankBusinesses([a,{...a,name:"B",email:b.email}])[0].name,"B");
});
