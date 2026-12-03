import { createHash, createPrivateKey, sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

const tokenUrl = "https://oauth2.googleapis.com/token";
const api = "https://www.googleapis.com/calendar/v3";
const prefix = "/api/oficina/calendario/";
const testCalendar = "Biz Radar · Pruebas";
const testEvent = "[PRUEBA] Biz Radar · Cita ficticia";
const zone = "Europe/Madrid";
const scopes = ["calendar.calendars.readonly", "calendar.events", "calendar.events.freebusy"]
  .map(scope => "https://www.googleapis.com/auth/" + scope).join(" ");
const localPeers = new Set(["127.0.0.1", "::ffff:127.0.0.1", "::1"]);
const localHost = /^(127\.0\.0\.1|localhost|\[::1\]):5173$/;
const formatError = "Elige una fecha futura válida (como máximo dentro de 30 días).";

class CalendarError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function notConfigured() {
  return new CalendarError(503, "Configura el calendario de pruebas y la cuenta de servicio en este PC.");
}

function noPermission() {
  return new CalendarError(403, "Google no permite acceder a la agenda de prueba. Comprueba el identificador, la API y el permiso de la cuenta de servicio.");
}

function retry() {
  return new CalendarError(502, "Google no confirmó el resultado. Reintenta con la misma fecha y hora para comprobar si la cita ya existe.");
}

const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");

async function google(fetchImpl, url, init) {
  try {
    return await fetchImpl(url, { ...init, redirect: "error", signal: AbortSignal.timeout(8000) });
  } catch {
    throw retry();
  }
}

async function parse(response) {
  try { return await response.json(); } catch { throw retry(); }
}

function checkStatus(response) {
  if ([401, 403, 404].includes(response.status)) throw noPermission();
  if (!response.ok) throw retry();
}

async function connect(env, fetchImpl, now) {
  const id = env.BIZRADAR_TEST_CALENDAR_ID?.trim();
  const keyFile = env.BIZRADAR_GOOGLE_KEY_FILE;
  if (!/^[a-z0-9._%+-]+@group\.calendar\.google\.com$/i.test(id ?? "") ||
      !keyFile || !isAbsolute(keyFile)) throw notConfigured();
  let key;
  let privateKey;
  try {
    key = JSON.parse(await readFile(keyFile, "utf8"));
    if (key.type !== "service_account" || !/^[a-z0-9._-]+@[a-z0-9.-]+\.iam\.gserviceaccount\.com$/i.test(key.client_email)) throw notConfigured();
    privateKey = createPrivateKey(key.private_key);
    if (privateKey.asymmetricKeyType !== "rsa") throw notConfigured();
  } catch {
    throw notConfigured();
  }

  const iat = Math.floor(now() / 1000);
  const claims = { iss: key.client_email, scope: scopes, aud: tokenUrl, iat, exp: iat + 3600 };
  const input = encode({ alg: "RS256", typ: "JWT" }) + "." + encode(claims);
  const assertion = input + "." + sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url");
  const token = await google(fetchImpl, tokenUrl, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (token.status === 400) throw noPermission();
  checkStatus(token);
  const { access_token: accessToken } = await parse(token);
  if (typeof accessToken !== "string" || !accessToken) throw retry();
  const encoded = encodeURIComponent(id);
  const calendar = async (path, body) => google(fetchImpl, api + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + accessToken,
      ...(body && { "Content-Type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  const result = await calendar("/calendars/" + encoded);
  checkStatus(result);
  if ((await parse(result))?.summary !== testCalendar) {
    throw new CalendarError(409, "La agenda configurada no se llama «Biz Radar · Pruebas». No se ha escrito ningún evento.");
  }
  return { calendar, id, events: "/calendars/" + encoded + "/events" };
}

async function requestSlot(req, now) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
    throw new CalendarError(415, "Envía una solicitud JSON desde Biz Radar.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > 512) throw new CalendarError(413, "Solicitud demasiado larga.");
    chunks.push(Buffer.from(chunk));
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch {
    throw new CalendarError(400, formatError);
  }
  if (!body || Object.keys(body).length !== 1 || typeof body.inicio !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(body.inicio)) {
    throw new CalendarError(400, formatError);
  }
  const start = Date.parse(body.inicio);
  if (!Number.isFinite(start) || new Date(start).toISOString() !== body.inicio ||
      start <= now() || start > now() + 30 * 24 * 3600000) throw new CalendarError(400, formatError);
  return { inicio: body.inicio, fin: new Date(start + 30 * 60000).toISOString() };
}

async function confirm({ calendar, id, events }, { inicio, fin }) {
  // Hex is a valid subset of Calendar's base32hex event ID alphabet.
  const key = createHash("sha256").update("bizradar-calendar-test-v1\n" + id + "\n" + inicio).digest("hex");
  const matches = event => event?.id === key && event.status === "confirmed" &&
    event.extendedProperties?.private?.bizRadarPrueba === key &&
    Date.parse(event.start?.dateTime) === Date.parse(inicio) && Date.parse(event.end?.dateTime) === Date.parse(fin);
  async function lookup() {
    const response = await calendar(events + "/" + key);
    if (response.status === 404) return null;
    checkStatus(response);
    if (!matches(await parse(response))) {
      throw new CalendarError(409, "Existe un evento de prueba que no coincide. Revísalo en Google Calendar.");
    }
    return { estado: "ya_existia", eventId: key };
  }

  const existing = await lookup();
  if (existing) return existing;
  const response = await calendar("/freeBusy", { timeMin: inicio, timeMax: fin, items: [{ id }] });
  checkStatus(response);
  const availability = (await parse(response))?.calendars?.[id];
  if (!availability || availability.errors?.length || !Array.isArray(availability.busy)) throw noPermission();
  if (availability.busy.length) throw new CalendarError(409, "La agenda está ocupada en esa franja. Elige otra hora.");
  const write = await calendar(events + "?sendUpdates=none", {
    id: key,
    summary: testEvent,
    start: { dateTime: inicio, timeZone: zone },
    end: { dateTime: fin, timeZone: zone },
    extendedProperties: { private: { bizRadarPrueba: key } },
    reminders: { useDefault: false },
  });
  if (write.status === 409) {
    const reconciled = await lookup();
    if (reconciled) return reconciled;
    throw retry();
  }
  checkStatus(write);
  if (!matches(await parse(write))) throw retry();
  return { estado: "creada", eventId: key };
}

export function googleCalendarMiddleware({ env = process.env, fetchImpl = fetch, now = Date.now } = {}) {
  let active = false;
  return async (req, res, next) => {
    const status = req.url === prefix + "estado";
    const create = req.url === prefix + "prueba";
    if (!status && !create) return next();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    let locked = false;
    try {
      const { host, origin } = req.headers;
      const sameOrigin = origin === "http://" + host || (status && !origin && req.headers["sec-fetch-site"] === "same-origin");
      if (!localPeers.has(req.socket.remoteAddress) || !localHost.test(host ?? "") || !sameOrigin) {
        throw new CalendarError(403, "Abre este panel desde Biz Radar en tu PC.");
      }
      const method = status ? "GET" : "POST";
      if (req.method !== method) {
        res.setHeader("Allow", method);
        throw new CalendarError(405, "Método no admitido.");
      }
      if (active) throw new CalendarError(429, "Ya hay una comprobación en curso.");
      active = locked = true;
      const slot = create ? await requestSlot(req, now) : null;
      const connection = await connect(env, fetchImpl, now);
      const result = create ? await confirm(connection, slot) : { estado: "acceso_lectura", calendario: testCalendar };
      if (!res.destroyed) res.end(JSON.stringify(result));
    } catch (error) {
      if (!res.destroyed) {
        res.statusCode = error instanceof CalendarError ? error.status : 502;
        res.end(JSON.stringify({ error: error instanceof CalendarError ? error.message : "No se pudo comprobar la agenda." }));
      }
    } finally {
      if (locked) active = false;
    }
  };
}
