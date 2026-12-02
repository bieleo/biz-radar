import { createClient } from "@base44/sdk";
import { getAppParams } from "@/lib/app-params";
import { localBrowserClient } from "@/lib/local/browser-client";
import { LOCAL_MODE } from "@/lib/local/mode";

const { appId, token, functionsVersion, appBaseUrl } = getAppParams();

export const base44 = LOCAL_MODE ? localBrowserClient : createClient({ appId, token: token ?? undefined, functionsVersion, serverUrl: "", appBaseUrl });
