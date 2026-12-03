import { createChallengeStore } from "../../../../../api/src/db/challenges";
import { forTenant } from "../../../../../api/src/db/tenant";
import { passkeyConfig } from "../../../../../api/src/modules/identity/config";
import { clearCookie, setCookie } from "../../../../../api/src/modules/identity/cookie";
import { readPasskeyRequest } from "../../../../../api/src/modules/identity/guard";
import * as passkeys from "../../../../../api/src/modules/identity/passkey";
import type { SessionStore } from "../../../../../api/src/modules/identity/ports";
import { makeSession } from "../../../../../api/src/modules/identity/session";
import { database, getSession, logFailure, secureCookie } from "./identity";

type Config = ReturnType<typeof passkeyConfig>;
type Run = (body: Record<string, unknown>, config: Config) => Promise<Response>;

function reply(data: unknown, status = 200, cookie?: string) {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return Response.json(data, { status, headers });
}

// Every POST here: configuration read per request, then CSRF and body checks, then the route.
async function post(route: string, request: Request, run: Run) {
  try {
    const config = passkeyConfig();
    let guarded;
    try {
      guarded = await readPasskeyRequest(request, config.origin);
    } catch {
      return reply({ error: "could not read the request" }, 400); // the client went away mid-body
    }
    return guarded.ok ? await run(guarded.body, config) : guarded.response;
  } catch (e) {
    logFailure(route, e);
    return reply({ error: "server error" }, 500);
  }
}

export const loginOptions = (request: Request) =>
  post("POST /api/login/options", request, async (_body, { rpId }) =>
    reply(await passkeys.loginOptions({ challenges: createChallengeStore(database()), rpId })));

export const loginVerify = (request: Request) =>
  post("POST /api/login/verify", request, async (body, config) => {
    const db = database();
    const result = await passkeys.verifyLogin({ db, challenges: createChallengeStore(db), ...config }, body);
    if (!result.ok) {
      const { status, error, code, failure } = result;
      if (failure) console.warn(`POST /api/login/verify refused: ${failure.reason} tenant=${failure.tenantId}`);
      return reply({ error, code, ...(code === "origin-mismatch" ? { expected: config.origin } : {}) }, status);
    }
    const { tenantId, id, name, sv } = result.user;
    // Same default and parsing as the old server.
    const maxAge = Math.max(1, +(process.env.SESSION_DAYS || 90) || 90) * 86400;
    const token = makeSession(process.env.SESSION_SECRET ?? "", { tenantId, uid: id, sv, kind: "c", ttlMs: maxAge * 1000 });
    return reply({ user: { id, tenantId, name } }, 200, setCookie(secureCookie(), token, maxAge));
  });

// Only drops this browser's cookie, so it needs neither a session nor the database.
export const logout = (request: Request) =>
  post("POST /api/logout", request, async () => reply({ ok: true }, 200, clearCookie(secureCookie())));

type Deps = { store?: SessionStore; bump?: (tenantId: string, uid: string) => Promise<number | undefined> };

export const logoutAll = (request: Request, deps: Deps = {}) =>
  post("POST /api/logout/all", request, async () => {
    const session = await getSession(request, deps);
    if (!session) return reply({ error: "not signed in" }, 401);
    const bump = deps.bump ?? ((tenantId, uid) => forTenant(database(), tenantId).bumpSessionVersion(uid));
    if ((await bump(session.tenantId, session.uid)) === undefined) throw new Error("no user to sign out");
    return reply({ ok: true }, 200, clearCookie(secureCookie()));
  });
