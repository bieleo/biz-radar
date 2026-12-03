import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { googleCalendarMiddleware } from "../local-calendar.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const id = "pruebas@group.calendar.google.com";
const now = () => Date.parse("2030-01-01T10:00:00Z");
const slot = { inicio: "2030-01-01T12:30:00.000Z" };

async function harness(t, opts = {}) {
  const dir = await mkdtemp(join(tmpdir(), "biz-calendar-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const keyFile = join(dir, "test.json");
  await writeFile(keyFile, JSON.stringify({
    type: "service_account", client_email: "pruebas@example.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    token_uri: "https://ignored.invalid/token",
  }));
  const events = new Map();
  const calls = [];
  let inserts = 0;
  let writes = 0;
  const object = (data, status = 200) => Response.json(data, { status });
  const mw = googleCalendarMiddleware({
    now,
    env: { BIZRADAR_TEST_CALENDAR_ID: id, BIZRADAR_GOOGLE_KEY_FILE: keyFile, ...opts.env },
    async fetchImpl(raw, init) {
      const url = new URL(raw);
      calls.push(url.href);
      assert.equal(init.redirect, "error");
      if (url.hostname === "oauth2.googleapis.com") {
        assert.equal(url.pathname, "/token");
        const [header, claims, signature] = init.body.get("assertion").split(".");
        const decoded = JSON.parse(Buffer.from(claims, "base64url").toString());
        assert.equal(decoded.aud, url.href);
        assert.equal(decoded.iss, "pruebas@example.iam.gserviceaccount.com");
        assert.equal(decoded.sub, undefined);
        assert.equal(verify("RSA-SHA256", Buffer.from(header + "." + claims), publicKey, Buffer.from(signature, "base64url")), true);
        return object({ access_token: "mock-token" });
      }
      assert.equal(url.hostname, "www.googleapis.com");
      assert.equal(init.headers.Authorization, "Bearer mock-token");
      if (url.pathname.endsWith("/freeBusy")) {
        assert.deepEqual(JSON.parse(init.body).items, [{ id }]);
        return object({ calendars: { [id]: opts.availability ?? { busy: [] } } });
      }
      const root = "/calendar/v3/calendars/" + encodeURIComponent(id);
      if (url.pathname === root) {
        return object({ summary: opts.summary || "Biz Radar · Pruebas" }, opts.calendarStatus ?? 200);
      }
      if (url.pathname === root + "/events") {
        assert.equal(url.searchParams.get("sendUpdates"), "none");
        const event = JSON.parse(init.body);
        assert.equal(event.attendees, undefined);
        assert.deepEqual(event.reminders, { useDefault: false });
        assert.match(event.id, /^[0-9a-f]{64}$/);
        assert.equal(event.start.timeZone, "Europe/Madrid");
        inserts++;
        const saved = { ...event, status: "confirmed" };
        if (events.has(event.id)) return object({}, 409);
        events.set(event.id, saved);
        writes++;
        if (opts.lostResponse) throw new Error("Write saved but response lost");
        return object(saved);
      }
      assert.ok(url.pathname.startsWith(root + "/events/"));
      const event = events.get(url.pathname.split("/").at(-1));
      return event ? object(event) : object({}, 404);
    },
  });
  async function send(action, body, overrides = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify(body ?? {}))]);
    Object.assign(req, {
      url: "/api/oficina/calendario/" + action, method: action === "estado" ? "GET" : "POST",
      socket: { remoteAddress: "127.0.0.1" },
      headers: { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173", "content-type": "application/json" },
      ...overrides,
    });
    const res = { statusCode: 200, setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await mw(req, res, () => assert.fail("Ruta inesperada"));
    return { status: res.statusCode, body: res.body };
  }
  return { send, calls, counts: () => ({ inserts, writes }) };
}

test("el diagnóstico verifica la agenda privada de prueba sin escribir", async t => {
  const h = await harness(t);
  assert.deepEqual(await h.send("estado"), { status: 200, body: { estado: "acceso_lectura", calendario: "Biz Radar · Pruebas" } });
  assert.equal(h.calls.length, 2);
  assert.equal(h.counts().writes, 0);
});

test("la Oficina crea una cita ficticia y un segundo clic recupera el mismo evento", async t => {
  const h = await harness(t);
  const first = await h.send("prueba", slot);
  const next = await h.send("prueba", slot);
  assert.equal(first.status, 200);
  assert.equal(first.body.estado, "creada");
  assert.deepEqual(next.body, { estado: "ya_existia", eventId: first.body.eventId });
  assert.deepEqual(h.counts(), { inserts: 1, writes: 1 });
});

test("una respuesta perdida se recupera sin duplicar la cita", async t => {
  const h = await harness(t, { lostResponse: true });
  assert.equal((await h.send("prueba", slot)).status, 502);
  assert.equal((await h.send("prueba", slot)).body.estado, "ya_existia");
  assert.deepEqual(h.counts(), { inserts: 1, writes: 1 });
});

test("los conflictos, revocaciones y agendas personales no escriben eventos", async t => {
  for (const [options, code] of [
    [{ availability: { busy: [{ start: slot.inicio }] } }, 409],
    [{ calendarStatus: 403 }, 403],
    [{ availability: { busy: [], errors: [{ reason: "notFound" }] } }, 403],
    [{ summary: "Mi agenda" }, 409],
    [{ env: { BIZRADAR_TEST_CALENDAR_ID: "primary" } }, 503],
  ]) {
    const h = await harness(t, options);
    assert.equal((await h.send("prueba", slot)).status, code);
    assert.equal(h.counts().writes, 0);
  }
});

test("rechaza otras webs, solicitudes mal formadas y dos comprobaciones simultáneas", async t => {
  const h = await harness(t);
  assert.equal((await h.send("prueba", slot, { headers: { host: "127.0.0.1:5173", origin: "https://otra.test" } })).status, 403);
  assert.equal((await h.send("prueba", { ...slot, calendarId: "primary" })).status, 400);
  assert.equal((await h.send("prueba", { inicio: "2030-02-31T12:30:00.000Z" })).status, 400);
  assert.equal(h.calls.length, 0);
  const results = await Promise.all([h.send("prueba", slot), h.send("prueba", slot)]);
  assert.deepEqual(results.map(x => x.status).sort(), [200, 429]);
  assert.equal(h.counts().writes, 1);
});
