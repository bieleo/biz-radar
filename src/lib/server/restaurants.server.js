// Directorio abierto de restaurantes del Ayuntamiento de Barcelona.
// Descarga fija (no URLs de usuario), máximo 8 MB y tiempo acotado.
import { districtForPoint, districtByName } from "@/lib/districts";
import { dedupeKey } from "@/lib/format";
import { rankBusinesses } from "@/lib/search-priority";
const URL_CSV="https://opendata-ajuntament.barcelona.cat/data/dataset/b4d2cc2f-67dc-481a-a7cb-1999fd0d5740/resource/bce0486e-370e-4a72-903f-024ba8902ae1/download";
const LABEL="Directorio de restaurantes (Open Data BCN)";
function parse(text) {
  const first=text.split(/\r?\n/,1)[0]; const sep=first.split(";").length>first.split(",").length?";":",";
  const rows=[]; let row=[],v="",quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}
    else if(!quoted&&c===sep){row.push(v);v="";}
    else if(!quoted&&c==="\n"){row.push(v.replace(/\r$/,""));rows.push(row);row=[];v="";}
    else v+=c;}
  if(quoted) throw new Error("CSV incompleto");
  if(v||row.length){row.push(v);rows.push(row);} return rows;
}
export async function searchRestaurantDirectory({district,limit}) {
  const response=await fetch(URL_CSV,{signal:AbortSignal.timeout(25000)});
  if(!response.ok || !response.body) throw new Error("Directorio no disponible");
  const reader=response.body.getReader(), decoder=new TextDecoder(); let size=0,text="";
  try {for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8_000_000)throw new Error("Directorio demasiado grande");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
  finally {await reader.cancel().catch(()=>{});}
  const [header,...rows]=parse(text.replace(/^\uFEFF/,""));
  if(!header)throw new Error("Directorio vacío");
  const cols=header.map(s=>s.trim().toLowerCase());
  const col=(...names)=>names.map(n=>cols.indexOf(n)).find(i=>i>=0)??-1;
  const nameCol=col("name","nom","nom_equipament"), latCol=col("geo_epgs_4326_y","latitude","latitud","lat"), lonCol=col("geo_epgs_4326_x","longitude","longitud","lon");
  if([nameCol,latCol,lonCol].some(i=>i<0))throw new Error("Formato del directorio no reconocido");
  const streetCol=col("addresses_road_name","road_name","nom_via"), numberCol=col("addresses_start_street_number","start_street_number","num_policia_inicial"), idCol=col("register_id","id");
  const items=[];const seen=new Set();
  for(const row of rows){const name=row[nameCol]?.trim(),lat=Number(row[latCol]),lng=Number(row[lonCol]);if(!name||!Number.isFinite(lat)||!Number.isFinite(lng))continue;
    const d=districtForPoint(lat,lng);if(!d||(district!=="todas"&&d.name!==district))continue;
    const address=[row[streetCol],row[numberCol]].filter(Boolean).join(" ").trim();
    const key=address?dedupeKey(name,address):dedupeKey(name,"")+"|"+lat.toFixed(5)+","+lng.toFixed(5);
    if(seen.has(key))continue;seen.add(key);
    items.push({name,sector:"restaurantes",district:d.name,address,website:"",phone:"",lat,lng,source:"directorio_restaurantes",source_label:LABEL,source_date:"",confidence:address?75:60,external_id:"restaurant:"+(row[idCol]||key),dedupe_key:key,status:"nuevo",favorite:false});}
  return {items:rankBusinesses(items).slice(0,limit),truncated:items.length>limit,total_found:items.length,district_center:districtByName(district)?.center||null};
}
