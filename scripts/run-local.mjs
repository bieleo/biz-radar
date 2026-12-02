// Owned Windows launcher server. No shutdown HTTP endpoint or forced process kill.
import { createServer } from "vite";
import { createInterface } from "node:readline";
import process from "node:process";
import console from "node:console";
let server;
let stopping=false;
const input=createInterface({input:process.stdin,terminal:false});
async function stop() {
  if(stopping)return;
  stopping=true;
  try { if(server) await server.close(); }
  catch(error) { console.error(error); process.exitCode=1; }
  finally { input.close(); process.stdin.pause(); }
}
input.on("line",line=>{if(line.trim()==="stop")void stop();});
input.on("close",()=>{void stop();});
try {
  server=await createServer({configFile:"vite.local.config.js",mode:"biz-local"});
  if(stopping){await server.close();}else{
    await server.listen();
    if(stopping) await server.close(); else server.printUrls();
  }
} catch(error) {
  console.error(error);process.exitCode=1;
  await stop();
}
