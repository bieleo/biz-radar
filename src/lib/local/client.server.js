import { env } from "cloudflare:workers";
import { LOCAL_MODE } from "./mode";
import { createLocalStore } from "./store";

export function localServerClient(request) {
  // Local development only. Reject cross-origin calls, unknown hosts and non-loopback URLs.
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (!LOCAL_MODE || !env.BIZRADAR_LOCAL || url.origin !== "http://127.0.0.1:5173" ||
      (request.method !== "GET" && origin !== url.origin) || (origin && origin !== url.origin)) {
    throw Object.assign(new Error("Solo disponible en el navegador local de BizRadar"), { status: 403 });
  }
  return createLocalStore(env.BIZRADAR_LOCAL);
}
