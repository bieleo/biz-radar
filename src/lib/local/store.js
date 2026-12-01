// Small single-user KV adapter; compatible with the entity calls used by BizRadar.
export const ENTITY_NAMES = ["Candidate", "Activity", "Audit", "Enrichment", "Proposal", "Campaign", "EmailTemplate", "Task", "Setting"];
const LOCAL_USER = { id: "local-user", full_name: "BizRadar local", email: "", role: "admin" };
const error = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw error("Datos no válidos");
  const copy = JSON.parse(JSON.stringify(value));
  if (JSON.stringify(copy).length > 200000) throw error("Registro demasiado grande");
  for (const k of ["id", "created_date", "updated_date", "created_by_id", "__proto__", "constructor", "prototype"]) delete copy[k];
  return copy;
};
export function createLocalStore(kv) {
  const entities = Object.fromEntries(ENTITY_NAMES.map(name => {
    const prefix = name + ":";
    const get = async id => {
      if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw error("ID no válido");
      const row = await kv.get(prefix + id, "json");
      if (!row) throw error("Ficha no encontrada", 404);
      return row;
    };
    const rows = async (filter = {}) => {
      const result = [];
      let cursor;
      do {
        const page = await kv.list({ prefix, ...(cursor ? { cursor } : {}) });
        const batch = await Promise.all(page.keys.map(k => kv.get(k.name, "json")));
        result.push(...batch.filter(Boolean).filter(r => Object.entries(filter || {}).every(([k,v]) => r[k] === v)));
        if (page.list_complete) break;
        cursor = page.cursor;
      } while (cursor);
      return result;
    };
    const filter = async (criteria = {}, options = {}) => {
      const items = await rows(criteria);
      const sort = String(options.sort || "-created_date");
      const key = sort.replace(/^-/, "");
      items.sort((a,b) => (sort.startsWith("-") ? -1 : 1) * String(a[key] ?? "").localeCompare(String(b[key] ?? "")));
      const limit = Math.min(1000, Math.max(0, Number(options.limit ?? 100) || 0));
      const offset = Math.max(0, Math.trunc(Number(options.offset) || 0));
      return { items: items.slice(offset,offset+limit), total: items.length };
    };
    return [name, {
      get, filter, list: options => filter({},options),
      count: async criteria => (await rows(criteria)).length,
      aggregate: async ({ groupBy }) => {
        if (groupBy !== "status") throw error("Agrupación no admitida");
        const counts = new Map();
        for (const row of await rows()) { const status = row.status || "nuevo"; counts.set(status, (counts.get(status) || 0) + 1); }
        return { rows: [...counts].map(([status,count]) => ({status,count})) };
      },
      create: async data => {
        const now = new Date().toISOString();
        const row = { ...(name === "Candidate" ? { status: "nuevo", favorite: false, enriched: false } : {}), ...clean(data),
          id: crypto.randomUUID(), created_date: now, updated_date: now, created_by_id: LOCAL_USER.id };
        await kv.put(prefix + row.id, JSON.stringify(row));
        return row;
      },
      update: async (id, data) => {
        const row = { ...await get(id), ...clean(data), updated_date: new Date().toISOString() };
        await kv.put(prefix + id, JSON.stringify(row));
        return row;
      },
      delete: async id => { await get(id); await kv.delete(prefix + id); return { success: true }; }
    }];
  }));
  return { entities, auth: { me: async () => LOCAL_USER } };
}
