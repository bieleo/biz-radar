import { searchOverpass } from "@/lib/server/overpass.server";
import { searchCensus, censusAvailable } from "@/lib/server/census.server";
import { searchRestaurantDirectory } from "@/lib/server/restaurants.server";
import { mergeBusinesses } from "@/lib/search-priority";

export async function searchAllSources({district,sector,limit}) {
  const input={district,sector,limit};
  const sources=[["OpenStreetMap",searchOverpass(input)]];
  if(censusAvailable(sector)) sources.push(["Censo municipal",searchCensus(input)]);
  if(sector==="restaurantes") sources.push(["Directorio de restaurantes",searchRestaurantDirectory(input)]);
  const results=await Promise.allSettled(sources.map(s=>s[1]));
  const good=results.flatMap((r,i)=>r.status==="fulfilled"?[[sources[i][0],r.value]]:[]);
  if(!good.length) throw new Error("Ninguna fuente respondió. Prueba otra vez.");
  const merged=mergeBusinesses(good.map(([name,result])=>[name,result.items||[]]));
  const missing=results.flatMap((r,i)=>r.status==="rejected"?[sources[i][0]]:[]);
  const limited=good.some(([,r])=>r.truncated || r.items.length>=limit);
  return {items:merged.slice(0,limit),source:"Todas las fuentes",endpoint:null,fetched_at:new Date().toISOString(),
    total_found:merged.length,truncated:limited||merged.length>limit,
    district_center:good.find(([,r])=>r.district_center)?.[1].district_center||null,
    sources:results.map((r,i)=>({name:sources[i][0],count:r.status==="fulfilled"?r.value.items.length:0,ok:r.status==="fulfilled"})),
    note:missing.length?"Resultados parciales: no respondió "+missing.join(", ")+".":!merged.length?"No se encontraron negocios.":null};
}
