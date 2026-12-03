import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { cookieName, parseCookie } from "../../../../../api/src/modules/identity/cookie";
import type { SessionStore } from "../../../../../api/src/modules/identity/ports";
import { parseSession } from "../../../../../api/src/modules/identity/session";
import { createSessionStore } from "../../../../../api/src/modules/identity/store";

const HEADERS = { "Cache-Control": "no-store", Vary: "Cookie" };

// Errors (missing secret, store down) propagate on purpose: they must never read as "signed out".
export async function getSession(request: Request, deps: { store?: SessionStore } = {}) {
  // The secure cookie name follows NODE_ENV: a local `next start` over http uses __Host-gymsid, `next dev` uses gymsid.
  const token = parseCookie(request.headers.get("cookie") ?? undefined, cookieName(process.env.NODE_ENV === "production"));
  const secret = process.env.SESSION_SECRET ?? "";
  // `as never`: the types still come from two folders (api/ and next/ each have their own drizzle-orm).
  const store = deps.store ?? createSessionStore(drizzle(neon(process.env.DATABASE_URL ?? "")) as never);
  return parseSession(secret, token ?? "", store);
}

export async function me(request: Request, deps?: { store?: SessionStore }) {
  try {
    const s = await getSession(request, deps);
    // A deliberate minimal subset of SessionUser in api/openapi.yaml.
    return s
      ? Response.json({ user: { id: s.uid, tenantId: s.tenantId } }, { headers: HEADERS })
      : Response.json({ error: "not signed in" }, { status: 401, headers: HEADERS });
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    console.error("GET /api/me failed:", err.name + ": " + err.message.slice(0, 200));
    return Response.json({ error: "server error" }, { status: 500, headers: HEADERS });
  }
}
