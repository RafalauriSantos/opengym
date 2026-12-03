import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as schema from './schema';
import { authChallenges, passkeyCredentials, tenants, users } from './schema';

async function migratedDb() {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
  return db;
}

// Tables that are shared on purpose, without a tenant. Keep this list short.
const GLOBAL_TABLES = new Set(['documents', 'tenants', 'auth_challenges']); // documents: replaced by a tenant-scoped sync table in Phase C; tenants: the tenant itself; auth_challenges: made before the account is known (ADR-021)

describe('tenancy schema', () => {
  it('every table except the listed global ones has a tenant_id column', () => {
    const tables = Object.values(schema).filter(v => {
      try { return Boolean(getTableConfig(v as any).name); } catch { return false; }
    });
    const missing = tables
      .map(t => getTableConfig(t as any))
      .filter(c => !GLOBAL_TABLES.has(c.name) && !c.columns.some(col => col.name === 'tenant_id'))
      .map(c => c.name);
    expect(missing).toEqual([]);
  }, 30000);

  it('a passkey cannot point at a user of another tenant', async () => {
    const db = await migratedDb();
    await db.insert(tenants).values([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    await db.insert(users).values({ tenantId: 'a', id: 'u1', displayName: 'Ana' });
    await expect(
      db.insert(passkeyCredentials).values({ tenantId: 'b', id: 'cred1', userId: 'u1', publicKey: 'pk' }),
    ).rejects.toThrow();
  }, 30000);

  it('the same user id can exist in two tenants', async () => {
    const db = await migratedDb();
    await db.insert(tenants).values([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    await db.insert(users).values([
      { tenantId: 'a', id: 'u1', displayName: 'Ana' },
      { tenantId: 'b', id: 'u1', displayName: 'Bia' },
    ]);
    const rows = await db.select().from(users);
    expect(rows.map(r => r.tenantId).sort()).toEqual(['a', 'b']);
  }, 30000);

  it('a passkey id is unique across accounts, because sign-in finds the account by it (ADR-021)', async () => {
    const db = await migratedDb();
    await db.insert(tenants).values([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    await db.insert(users).values([{ tenantId: 'a', id: 'u1', displayName: 'Ana' }, { tenantId: 'b', id: 'u1', displayName: 'Bia' }]);
    await db.insert(passkeyCredentials).values({ tenantId: 'a', id: 'cred1', userId: 'u1', publicKey: 'pk' });
    await expect(
      db.insert(passkeyCredentials).values({ tenantId: 'b', id: 'cred1', userId: 'u1', publicKey: 'pk2' }),
    ).rejects.toThrow();
  }, 30000);

  it('a challenge exists before any account, and always says which ceremony it is for', async () => {
    const db = await migratedDb();
    const expiresAt = new Date(Date.now() + 60_000);
    await db.insert(authChallenges).values({ id: 'c1', challenge: 'x', kind: 'login', expiresAt });
    await expect(db.insert(authChallenges).values({ id: 'c2', challenge: 'x', expiresAt } as never)).rejects.toThrow();
    await expect(db.insert(authChallenges).values({ id: 'c1', challenge: 'y', kind: 'login', expiresAt })).rejects.toThrow();
  }, 30000);
});
