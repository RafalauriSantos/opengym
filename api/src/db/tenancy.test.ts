import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as schema from './schema.js';
import { passkeyCredentials, tenants, users } from './schema.js';

async function migratedDb() {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
  return db;
}

// Tables that are shared on purpose, without a tenant. Keep this list short.
const GLOBAL_TABLES = new Set(['documents', 'tenants']); // documents: replaced by a tenant-scoped sync table in Phase C; tenants: the tenant itself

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
});
