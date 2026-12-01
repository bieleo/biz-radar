// Pure helpers shared by management screens and tests.
export const MANAGEMENT_ENTITIES=["Candidate","Activity","Audit","Enrichment","Proposal","Campaign","EmailTemplate","Task","Setting"];
export async function listAll(entity) {
  const items=[];let offset=0;
  // Local RPC page size is 1000; collect all records, never call a paid service.
  for (;;) {
    const page=await entity.list({limit:250,offset,sort:"-created_date"});
    items.push(...page.items);offset+=page.items.length;
    if(!page.items.length||offset>=page.total) return items;
  }
}
export function statsFor(candidates, proposals) {
  const status={}, sectors={};
  for(const c of candidates){const s=c.status||"nuevo",k=c.sector||"sin sector";status[s]=(status[s]||0)+1;sectors[k]=(sectors[k]||0)+1;}
  return {total:candidates.length,clients:status.cliente||0,withEmail:candidates.filter(c=>c.email).length,
    withPhone:candidates.filter(c=>c.phone).length,withoutWeb:candidates.filter(c=>!c.website).length,
    conversion:candidates.length?Math.round((status.cliente||0)*100/candidates.length):0,status,sectors,
    proposals:proposals.length,setup:proposals.reduce((n,p)=>n+(Number(p.setup_price)||0),0),
    monthly:proposals.reduce((n,p)=>n+(Number(p.monthly_price)||0),0)};
}
export function renderTemplate(text,candidate,settings={}) {
  const replacements={negocio:candidate?.name||"",sector:candidate?.sector||"",distrito:candidate?.district||"",empresa:settings.company||"",firma:settings.signature||""};
  return String(text||"").replace(/\{\{(negocio|sector|distrito|empresa|firma)\}\}/g,(_,k)=>replacements[k]);
}
export function csvContacts(rows) {
  const keys=["name","sector","district","address","website","email","phone","status"];
  const quote=v=>{let s=String(v??""); if(/^[\s]*[=+@\-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  return "\uFEFF"+[keys.join(";"),...rows.map(r=>keys.map(k=>quote(r[k])).join(";"))].join("\r\n");
}
export function eligibleFollowups(candidates,tasks) {
  const open=new Set(tasks.filter(t=>t.status!=="hecha"&&t.kind==="seguimiento").map(t=>t.candidate_id));
  return candidates.filter(c=>["contactado","interesado"].includes(c.status)&&!open.has(c.id));
}
