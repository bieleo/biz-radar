import test from "node:test";
import assert from "node:assert/strict";
import { preliminary, rankBusinesses, mergeBusinesses } from "../src/lib/search-priority.js";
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
