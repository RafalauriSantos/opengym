import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { forTenant } from "../../../../../api/src/db/tenant";
import { makeSession } from "../../../../../api/src/modules/identity/session";
import { createSessionStore } from "../../../../../api/src/modules/identity/store";
import { me } from "../_lib/identity";

// Neon test database only; the string lives in the git-ignored api/.env.local. Skipped without it.
try { process.loadEnvFile("../api/.env.local"); } catch { /* no local file: the suite skips */ }
const url = process.env.DATABASE_URL_TEST;
const SECRET = "x".repeat(32);

describe.skipIf(!url)("GET /api/me against Neon", () => {
  beforeEach(() => { process.env.SESSION_SECRET = SECRET; });
  afterEach(() => { delete process.env.SESSION_SECRET; });

  it("200 for the user, 401 after a session version bump", async () => {
    const sql = neon(url!);
    const db = drizzle(sql);
    const tenantId = `t-me-${Date.now()}`;
    const uid = `u-me-${Date.now()}`;
    try {
      await sql.query("insert into tenants (id, name) values ($1, $2)", [tenantId, "me test"]);
      const t = forTenant(db as never, tenantId);
      await t.addUser({ id: uid, displayName: "Me Test" });
      const cookie = makeSession(SECRET, { tenantId, uid, sv: 0, kind: "c", ttlMs: 60_000 });
      const req = new Request("http://x/api/me", { headers: { cookie: `gymsid=${cookie}` } });
      const store = createSessionStore(db as never);
      const findUser = (tenant: string, id: string) => forTenant(db as never, tenant).getUser(id);

      const ok = await me(req, { store, findUser });
      expect(ok.status).toBe(200);
      expect(await ok.json()).toEqual({ user: { id: uid, tenantId, name: "Me Test" } });

      await t.bumpSessionVersion(uid);
      expect((await me(req, { store, findUser })).status).toBe(401);
    } finally {
      await sql.query("delete from users where tenant_id = $1", [tenantId]);
      await sql.query("delete from tenants where id = $1", [tenantId]);
    }
  }, 60000);
});
