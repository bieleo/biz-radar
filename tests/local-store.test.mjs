import test from "node:test";
import assert from "node:assert/strict";
import { createLocalStore } from "../src/lib/local/store.js";
function kv() {
  const records = new Map();
  return { get: async (k) => records.has(k) ? JSON.parse(records.get(k)) : null,
    put: async (k,v) => records.set(k,v), delete: async k => records.delete(k),
    list: async ({prefix}) => ({keys:[...records.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true}) };
}
test("CRM local: persistencia, filtros, contadores y edición", async () => {
  const db = kv();
  const c = createLocalStore(db).entities.Candidate;
  const a = await c.create({name:"Local A",status:"nuevo"});
  await c.create({name:"Local B",status:"cliente"});
  assert.equal(await c.count(),2);
  assert.equal((await c.filter({status:"cliente"})).items[0].name,"Local B");
  await c.update(a.id,{favorite:true,id:"otro"});
  const reopened = createLocalStore(db).entities.Candidate;
  assert.equal((await reopened.get(a.id)).favorite,true);
  assert.equal((await reopened.aggregate({groupBy:"status"})).rows.length,2);
  await reopened.delete(a.id);
  await assert.rejects(reopened.get(a.id));
  assert.equal(await reopened.count(),1);
});
test("separación de entidades", async () => {
  const {entities} = createLocalStore(kv());
  await entities.Proposal.create({content:"Prueba"});
  assert.equal(await entities.Candidate.count(),0);
  assert.equal(await entities.Proposal.count(),1);
});
