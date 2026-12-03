import { and, eq, sql } from 'drizzle-orm';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { passkeyCredentials, users } from './schema';

// Any Drizzle Postgres database: PGlite in tests, Neon in production.
type Db = PgDatabase<any, any, any>;

// The one read without a tenant (ADR-021, exception to ADR-010): at sign-in the credential id,
// unique across accounts, is all there is. It returns only the tenant; read the rest via forTenant.
export async function findTenantByPasskeyId(db: Db, credentialId: string): Promise<string | undefined> {
  const rows = await db.select({ tenantId: passkeyCredentials.tenantId }).from(passkeyCredentials)
    .where(eq(passkeyCredentials.id, credentialId)).limit(1);
  return rows[0]?.tenantId;
}

// The only way to reach account data (ADR-010). Every query carries the tenant, so a caller
// cannot read or write another account by forgetting a filter. Add a method here, not a query
// elsewhere.
export function forTenant(db: Db, tenantId: string) {
  if (!tenantId) throw new Error('forTenant needs a tenantId');
  const byTenant = (table: any) => eq(table.tenantId, tenantId);
  return {
    async addUser(user: { id: string; displayName: string }) {
      await db.insert(users).values({ tenantId, ...user });
    },
    async getUser(id: string) {
      const rows = await db.select().from(users).where(and(byTenant(users), eq(users.id, id))).limit(1);
      return rows[0];
    },
    async getSessionState(userId: string) {
      const rows = await db.select({ sv: users.sessionVersion, disabled: users.disabled }).from(users)
        .where(and(byTenant(users), eq(users.id, userId))).limit(1);
      return rows[0];
    },
    // Atomic increment in one statement; returns the new version, or undefined if no such user.
    async bumpSessionVersion(userId: string) {
      const rows = await db.update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` })
        .where(and(byTenant(users), eq(users.id, userId))).returning({ sv: users.sessionVersion });
      return rows[0]?.sv;
    },
    // Disabling also bumps sv in the same statement, so enabling again does not revive old sessions
    // (DECISIONS.md). Returns the current sv, or undefined if no such user.
    async setDisabled(userId: string, disabled: boolean) {
      const rows = await db.update(users)
        .set(disabled ? { disabled, sessionVersion: sql`${users.sessionVersion} + 1` } : { disabled })
        .where(and(byTenant(users), eq(users.id, userId))).returning({ sv: users.sessionVersion });
      return rows[0]?.sv;
    },
    listUsers() {
      return db.select().from(users).where(byTenant(users));
    },
    async addPasskey(passkey: { id: string; userId: string; publicKey: string }) {
      await db.insert(passkeyCredentials).values({ tenantId, ...passkey });
    },
    async getPasskey(id: string) {
      const rows = await db.select().from(passkeyCredentials)
        .where(and(byTenant(passkeyCredentials), eq(passkeyCredentials.id, id))).limit(1);
      return rows[0];
    },
    async touchPasskey(id: string, counter: number) {
      await db.update(passkeyCredentials).set({ counter: sql`greatest(${passkeyCredentials.counter}, ${counter})`, lastUsedAt: new Date() })
        .where(and(byTenant(passkeyCredentials), eq(passkeyCredentials.id, id)));
    },
    listPasskeys() {
      return db.select().from(passkeyCredentials).where(byTenant(passkeyCredentials));
    },
  };
}
