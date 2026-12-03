import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { makeSession } from "../../../../../api/src/modules/identity/session";
import { me } from "../_lib/identity";

const SECRET = "x".repeat(32);
const store = { find: async () => ({ sv: 0, disabled: false }) };
const mk = (o: { now?: number } = {}) => makeSession(SECRET, { tenantId: "t1", uid: "u1", sv: 0, kind: "c", ttlMs: 60_000, ...o });
const req = (cookie?: string, name = "gymsid") => new Request("http://x/api/me", { headers: cookie ? { cookie: `${name}=${cookie}` } : {} });
const boom = { find: async () => { throw new Error("db password leaked"); } };
const findUser = async () => ({ displayName: "Ana" });

beforeEach(() => { process.env.SESSION_SECRET = SECRET; });
afterEach(() => {
  delete process.env.SESSION_SECRET;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("no cookie: 401", async () => {
  const res = await me(req(), { store, findUser });
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: "not signed in" });
});
it("valid cookie: 200, user with id, tenantId and name only", async () => {
  const res = await me(req(mk()), { store, findUser });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ user: { id: "u1", tenantId: "t1", name: "Ana" } });
});
it("tampered cookie: 401", async () => {
  expect((await me(req(mk().replace("u1", "u2")), { store, findUser })).status).toBe(401);
});
it("expired cookie: 401", async () => {
  expect((await me(req(mk({ now: Date.now() - 120_000 })), { store, findUser })).status).toBe(401);
});
it("store error: 500, generic body", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await me(req(mk()), { store: boom, findUser });
  expect(res.status).toBe(500);
  expect(await res.text()).toBe('{"error":"server error"}');
});
it("missing secret: 500, not 401", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  delete process.env.SESSION_SECRET;
  expect((await me(req(mk()), { store, findUser })).status).toBe(500);
});
it("missing DATABASE_URL with a valid session: 500, not 401", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("DATABASE_URL", "");
  expect((await me(req(mk()))).status).toBe(500);
});
it("cookie name: __Host-gymsid in production, gymsid in test", async () => {
  expect((await me(req(mk(), "gymsid"), { store, findUser })).status).toBe(200);
  vi.stubEnv("NODE_ENV", "production");
  expect((await me(req(mk(), "gymsid"), { store, findUser })).status).toBe(401);
  expect((await me(req(mk(), "__Host-gymsid"), { store, findUser })).status).toBe(200);
});
it("every outcome is no-store and varies on Cookie", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const res of [await me(req(mk()), { store, findUser }), await me(req(), { store, findUser }), await me(req(mk()), { store: boom, findUser })]) {
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("vary")).toBe("Cookie");
  }
});
it("logs name and truncated message, never the cookie or the secret", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const cookie = mk();
  const leaky = { find: async () => { throw new TypeError("boom " + "y".repeat(500)); } };
  await me(req(cookie), { store: leaky });
  expect(spy).toHaveBeenCalledTimes(1);
  const [label, text] = spy.mock.calls[0] as [string, string];
  expect(label).toBe("GET /api/me failed:");
  expect(text.startsWith("TypeError: ")).toBe(true);
  expect(text.length).toBeLessThanOrEqual("TypeError: ".length + 200);
  expect(text).not.toContain(SECRET);
  expect(text).not.toContain(cookie);
});
it("never logs a database URL", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const leaky = { find: async () => { throw new Error("cannot reach postgresql://u:hunter2@db/x"); } };
  await me(req(mk()), { store: leaky, findUser });
  expect(JSON.stringify(spy.mock.calls)).not.toContain("hunter2");
});
it("route is force-dynamic", async () => {
  expect((await import("./route")).dynamic).toBe("force-dynamic");
});
it("a user that is gone: 401", async () => {
  expect((await me(req(mk()), { store, findUser: async () => undefined })).status).toBe(401);
});
