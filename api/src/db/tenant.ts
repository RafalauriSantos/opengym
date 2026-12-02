import { and, eq } from 'drizzle-orm';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { passkeyCredentials, users } from './schema.js';

// Any Drizzle Postgres database: PGlite in tests, Neon in production.
type Db = PgDatabase<any, any, any>;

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
    listPasskeys() {
      return db.select().from(passkeyCredentials).where(byTenant(passkeyCredentials));
    },
  };
}
