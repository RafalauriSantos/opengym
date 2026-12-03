import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as domain from "../../../../../api/src/modules/identity/passkey";
import { parseSession } from "../../../../../api/src/modules/identity/session";
import { me } from "../_lib/identity";
import { loginOptions, loginVerify, logout, logoutAll } from "../_lib/passkey";

// The ceremony itself is tested in api/ (passkey.test.ts). Here: HTTP, cookie and CSRF.
vi.mock("../../../../../api/src/modules/identity/passkey", () => ({ loginOptions: vi.fn(), verifyLogin: vi.fn() }));

const ORIGIN = "https://gym.example.com";
const SECRET = "x".repeat(32);
const user = { tenantId: "t1", id: "u1", name: "Ana", sv: 0 };
const store = { find: async () => ({ sv: 0, disabled: false }) };
const findUser = async () => ({ displayName: "Ana" });

const post = (body: BodyInit = "{}", headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/x`, {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers },
    body,
    duplex: "half",
  } as RequestInit);
const session = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;

beforeEach(() => {
  vi.stubEnv("RP_ID", "gym.example.com");
  vi.stubEnv("ORIGIN", ORIGIN);
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("SESSION_DAYS", "");
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/x"); // never queried: the domain is mocked
  vi.mocked(domain.verifyLogin).mockResolvedValue({ ok: true, user });
  vi.mocked(domain.loginOptions).mockResolvedValue({ cid: "c1", options: { challenge: "abc" } } as never);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("POST /api/login/options", () => {
  it("answers cid and options", async () => {
    const res = await loginOptions(post());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cid: "c1", options: { challenge: "abc" } });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("POST /api/login/verify", () => {
  it.each(["test", "production"])("sets a cookie that GET /api/me accepts (NODE_ENV=%s)", async (env) => {
    vi.stubEnv("NODE_ENV", env);
    const res = await loginVerify(post('{"cid":"c1"}'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { id: "u1", tenantId: "t1", name: "Ana" } });
    expect(res.headers.get("cache-control")).toBe("no-store");
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie.startsWith(env === "production" ? "__Host-gymsid=" : "gymsid=")).toBe(true);
    expect(cookie).toContain("Path=/; Max-Age=7776000; HttpOnly;");
    expect(cookie.includes("Secure")).toBe(env === "production");
    expect(cookie).toContain("SameSite=Lax");
    const seen = await me(new Request("http://x/api/me", { headers: { cookie: session(res) } }), { store, findUser });
    expect(await seen.json()).toEqual({ user: { id: "u1", tenantId: "t1", name: "Ana" } });
  });

  it("takes the lifetime from SESSION_DAYS, in the cookie and in the token", async () => {
    vi.stubEnv("SESSION_DAYS", "2");
    const res = await loginVerify(post());
    expect(res.headers.get("set-cookie")).toContain("Max-Age=172800;");
    const s = await parseSession(SECRET, session(res).slice("gymsid=".length), store);
    expect(Math.abs(s!.exp - Date.now() - 172_800_000)).toBeLessThan(5000);
    expect(s!.kind).toBe("c");
  });

  it("passes a refusal through with its status and code, and no cookie", async () => {
    vi.mocked(domain.verifyLogin).mockResolvedValue({ ok: false, status: 403, error: "no", code: "disabled" });
    const res = await loginVerify(post());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "no", code: "disabled" });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("adds the expected origin to origin-mismatch", async () => {
    vi.mocked(domain.verifyLogin).mockResolvedValue({ ok: false, status: 400, error: "verification failed", code: "origin-mismatch" });
    expect(await (await loginVerify(post())).json()).toEqual({ error: "verification failed", code: "origin-mismatch", expected: ORIGIN });
  });

  it("answers a generic 500 and logs no query parameters", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(domain.verifyLogin).mockRejectedValue(new Error("Failed query: delete from x\nparams: secret-cid"));
    const res = await loginVerify(post());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "server error" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("secret-cid");
  });

  it("never logs a database URL", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    // The second URL straddles the 200 character cut: it must be redacted before cutting.
    for (const message of ["bad postgres://u:hunter2@db/x now", "y".repeat(185) + " postgresql://u:hunter2@db/x"]) {
      vi.mocked(domain.verifyLogin).mockRejectedValue(new Error(message));
      await loginVerify(post());
    }
    const logged = JSON.stringify(spy.mock.calls);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(logged).not.toContain("hunter2");
    expect(logged).not.toContain("postgres");
    expect(logged).toContain("bad [database url] now");
  });

  it("logs a failed verification as a fixed code and the tenant, and does not answer them", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failure = { reason: "counter-regression", tenantId: "t1" } as const;
    vi.mocked(domain.verifyLogin).mockResolvedValue({ ok: false, status: 400, error: "verification failed", failure });
    const res = await loginVerify(post());
    expect(await res.json()).toEqual({ error: "verification failed" });
    expect(spy.mock.calls).toEqual([["POST /api/login/verify refused: counter-regression tenant=t1"]]);
  });

  it("answers 400 without logging when the client drops the body", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = new ReadableStream({ pull: (c) => c.error(new Error("aborted")) });
    const res = await loginVerify(post(broken));
    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(spy).not.toHaveBeenCalled();
    expect(domain.verifyLogin).not.toHaveBeenCalled();
  });
});

describe("POST /api/logout", () => {
  it("clears the cookie, with or without a session and without a database", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const res = await logout(post());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("set-cookie")).toBe("gymsid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("POST /api/logout/all", () => {
  const signedIn = async () => ({ cookie: session(await loginVerify(post())) });

  it("401 without a session, and nothing is bumped", async () => {
    const bump = vi.fn();
    const res = await logoutAll(post(), { store, bump });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "not signed in" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(bump).not.toHaveBeenCalled();
  });

  it("bumps the session user's version and clears the cookie", async () => {
    const bump = vi.fn(async () => 1);
    const res = await logoutAll(post("{}", await signedIn()), { store, bump });
    expect(res.status).toBe(200);
    expect(bump).toHaveBeenCalledWith("t1", "u1");
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("fails, keeping the cookie, when no user was bumped", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await logoutAll(post("{}", await signedIn()), { store, bump: async () => undefined });
    expect(res.status).toBe(500);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("refuses a cross-site request even with a valid cookie", async () => {
    const bump = vi.fn();
    const res = await logoutAll(post("{}", { ...(await signedIn()), "sec-fetch-site": "cross-site" }), { store, bump });
    expect(res.status).toBe(403);
    expect(bump).not.toHaveBeenCalled();
  });
});

describe("every POST route", () => {
  const routes = { loginOptions, loginVerify, logout, logoutAll };

  it.each(Object.entries(routes))("%s refuses a cross-site request with origin-mismatch", async (_, handler) => {
    const res = await handler(post("{}", { "sec-fetch-site": "cross-site" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "origin-mismatch", expected: ORIGIN });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(domain.verifyLogin).not.toHaveBeenCalled();
    expect(domain.loginOptions).not.toHaveBeenCalled();
  });

  const missing = ["RP_ID", "ORIGIN"].flatMap((name) => Object.keys(routes).map((route) => [route, name] as const));

  it.each(missing)("%s without %s: 500, and neither the domain nor the database is called", async (route, name) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv(name, "");
    const find = vi.fn();
    const bump = vi.fn();
    const handler = routes[route as keyof typeof routes] as typeof logoutAll;
    const res = await handler(post("{}", { cookie: "gymsid=x" }), { store: { find }, bump });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "server error" });
    for (const fn of [domain.loginOptions, domain.verifyLogin, find, bump]) expect(fn).not.toHaveBeenCalled();
  });

  it("is exported as POST by its route file", async () => {
    for (const path of ["./options/route", "./verify/route", "../logout/route", "../logout/all/route"]) {
      expect(typeof (await import(path)).POST).toBe("function");
    }
  });
});
