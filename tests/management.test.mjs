import test from "node:test";import assert from "node:assert/strict";
import {statsFor,renderTemplate,csvContacts,eligibleFollowups,listAll} from "../src/lib/local/management.js";
import {createLocalStore} from "../src/lib/local/store.js";
test("analytics are derived from real rows",()=>{const s=statsFor([{status:"cliente",email:"x@y.es"},{status:"nuevo"}],[{setup_price:300,monthly_price:20}]);assert.equal(s.conversion,50);assert.equal(s.withEmail,1);assert.equal(s.setup,300)});
test("templates substitute only supported variables",()=>assert.equal(renderTemplate("Hola {{negocio}} de {{empresa}}",{name:"A"},{company:"B"}),"Hola A de B"));
test("CSV protects formulas",()=>assert.ok(csvContacts([{name:"=1+2"}]).includes("'=1+2")));
test("followups exclude open tasks",()=>assert.deepEqual(eligibleFollowups([{id:"1",status:"contactado"},{id:"2",status:"interesado"},{id:"3",status:"nuevo"}],[{candidate_id:"1",kind:"seguimiento",status:"pendiente"}]).map(x=>x.id),["2"]));
test("listAll paginates",async()=>{const data=Array.from({length:501},(_,i)=>({id:i}));const actual=await listAll({list:async({offset,limit})=>({items:data.slice(offset,offset+limit),total:data.length})});assert.equal(actual.length,501)});
test("management entities persist separately",async()=>{const map=new Map();const kv={get:async k=>map.has(k)?JSON.parse(map.get(k)):null,put:async(k,v)=>map.set(k,v),delete:async k=>map.delete(k),list:async({prefix})=>({keys:[...map.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})};const db=createLocalStore(kv);await db.entities.Campaign.create({name:"Test"});assert.equal(await db.entities.Campaign.count(),1);assert.equal(await db.entities.Candidate.count(),0)});
