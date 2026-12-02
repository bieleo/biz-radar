import { localEntityRpc } from "./rpc";
const entities = Object.fromEntries(["Candidate","Activity","Audit","Enrichment","Proposal","Campaign","EmailTemplate","Task","Setting"].map(entity => [
  entity, Object.fromEntries(["get","list","filter","count","aggregate","create","update","delete"].map(action => [
    action, (...args) => localEntityRpc({data:{entity,action,args}})
  ]))
]));
export const localBrowserClient = {
  entities, auth: {
    hasToken: () => typeof window !== "undefined" && window.location.origin === "http://127.0.0.1:5173",
    me: async () => ({id:"local-user",full_name:"BizRadar local",email:"",role:"admin"}),
    logout: () => { window.location.href = "/"; },
    redirectToLogin: () => { window.location.href = "/"; }
  }
};
