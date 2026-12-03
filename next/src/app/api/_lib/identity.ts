import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { forTenant } from "../../../../../api/src/db/tenant";
import { cookieName, parseCookie } from "../../../../../api/src/modules/identity/cookie";
import type { SessionStore } from "../../../../../api/src/modules/identity/ports";
import { parseSession } from "../../../../../api/src/modules/identity/session";
import { createSessionStore } from "../../../../../api/src/modules/identity/store";

const HEADERS = { "Cache-Control": "no-store", Vary: "Cookie" };

// `as never`: the types still come from two folders (api/ and next/ each have their own drizzle-orm).
export const database = () => drizzle(neon(process.env.DATABASE_URL ?? "")) as never;

// The secure cookie name follows NODE_ENV: a local `next start` over http uses __Host-gymsid, `next dev` uses gymsid.
export const secureCookie = () => process.env.NODE_ENV === "production";

// Name and a truncated message only. Drizzle appends the query parameters to its message, so they are cut.
// A database URL carries the password: redacted before truncating, so a cut cannot leave half of it.
export function logFailure(route: string, e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e));
  console.error(`${route} failed:`, err.name + ": " + err.message.split("params:")[0]!.replace(/postgres(ql)?:\/\/\S+/gi, "[database url]").slice(0, 200));
}

// Errors (missing secret, store down) propagate on purpose: they must never read as "signed out".
export async function getSession(request: Request, deps: { store?: SessionStore } = {}) {
  const token = parseCookie(request.headers.get("cookie") ?? undefined, cookieName(secureCookie()));
  const secret = process.env.SESSION_SECRET ?? "";
  const store = deps.store ?? createSessionStore(database());
  return parseSession(secret, token ?? "", store);
}

type FindUser = (tenantId: string, uid: string) => Promise<{ displayName: string } | undefined>;

export async function me(request: Request, deps: { store?: SessionStore; findUser?: FindUser } = {}) {
  const findUser: FindUser = deps.findUser ?? ((tenantId, uid) => forTenant(database(), tenantId).getUser(uid));
  try {
    const s = await getSession(request, deps);
    const user = s && (await findUser(s.tenantId, s.uid));
    // A deliberate minimal subset of SessionUser in api/openapi.yaml.
    return s && user
      ? Response.json({ user: { id: s.uid, tenantId: s.tenantId, name: user.displayName } }, { headers: HEADERS })
      : Response.json({ error: "not signed in" }, { status: 401, headers: HEADERS });
  } catch (e) {
    logFailure("GET /api/me", e);
    return Response.json({ error: "server error" }, { status: 500, headers: HEADERS });
  }
}
