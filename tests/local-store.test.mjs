import test from "node:test";
import assert from "node:assert/strict";
import { createLocalStore } from "../src/lib/local/store.js";
import { removeCandidate } from "../src/lib/remove-candidate.js";
function kv() {
  const records = new Map();
  return { get: async (k) => records.has(k) ? JSON.parse(records.get(k)) : null,
    put: async (k,v) => records.set(k,v), delete: async k => records.delete(k),
    list: async ({prefix}) => ({keys:[...records.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true}) };
}
test("el CRM elimina solo el negocio elegido y permite reintentar un borrado interrumpido", async () => {
  const db = createLocalStore(kv());
  const { Candidate, Audit, Task, Activity } = db.entities;
  const user = await db.auth.me();
  const negocio = await Candidate.create({ name: "Prueba" });
  const otro = await Candidate.create({ name: "Conservar" });
  await Promise.all(Array.from({ length: 51 }, () => Audit.create({ candidate_id: negocio.id })));
  await Task.create({ candidate_id: negocio.id });
  await Activity.create({ candidate_id: otro.id });
  await assert.rejects(removeCandidate(db, { id: "otro", role: "user" }, negocio.id, true));
  assert.equal(await Audit.count(), 51);
  const borrarTarea = Task.delete;
  Task.delete = async () => { throw new Error("Conexión interrumpida"); };
  await assert.rejects(removeCandidate(db, user, negocio.id, true));
  assert.equal((await Candidate.get(negocio.id)).name, "Prueba");
  Task.delete = borrarTarea;
  await removeCandidate(db, user, negocio.id, true);
  await removeCandidate(db, user, negocio.id, true);
  assert.equal(await Candidate.count(), 1);
  assert.equal((await Candidate.get(otro.id)).name, "Conservar");
  assert.equal(await Audit.count(), 0);
  assert.equal(await Task.count(), 0);
  assert.equal(await Activity.count(), 1);
});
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
