import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { forTenant } from './tenant.js';
import { tenants } from './schema.js';

async function twoTenants() {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
  await db.insert(tenants).values([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
  return db;
}

describe('forTenant: every read and write stays inside one account', () => {
  let db: Awaited<ReturnType<typeof twoTenants>>;
  beforeEach(async () => {
    db = await twoTenants();
    await forTenant(db, 'a').addUser({ id: 'u1', displayName: 'Ana' });
    await forTenant(db, 'b').addUser({ id: 'u1', displayName: 'Bia' });
    await forTenant(db, 'a').addPasskey({ id: 'c1', userId: 'u1', publicKey: 'pk-a' });
  }, 30000);

  it('lists only the users of its own account', async () => {
    const names = (await forTenant(db, 'a').listUsers()).map(u => u.displayName);
    expect(names).toEqual(['Ana']);
  });

  it('gets a user by id only from its own account', async () => {
    expect((await forTenant(db, 'a').getUser('u1'))?.displayName).toBe('Ana');
    expect((await forTenant(db, 'b').getUser('u1'))?.displayName).toBe('Bia');
  });

  it('cannot read another account\'s passkey, even with its id', async () => {
    expect(await forTenant(db, 'b').getPasskey('c1')).toBeUndefined();
    expect(await forTenant(db, 'b').listPasskeys()).toEqual([]);
    expect((await forTenant(db, 'a').listPasskeys()).map(p => p.id)).toEqual(['c1']);
  });

  it('refuses to be built without a tenant', () => {
    expect(() => forTenant(db, '')).toThrow(/tenantId/);
  });
});
