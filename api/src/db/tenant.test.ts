import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { findTenantByPasskeyId, forTenant } from './tenant';
import { tenants } from './schema';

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

  it('reads session state: defaults, unknown user, and never another account\'s user', async () => {
    expect(await forTenant(db, 'a').getSessionState('u1')).toEqual({ sv: 0, disabled: false });
    expect(await forTenant(db, 'a').getSessionState('nope')).toBeUndefined();
    await forTenant(db, 'a').bumpSessionVersion('u1');
    expect(await forTenant(db, 'b').getSessionState('u1')).toEqual({ sv: 0, disabled: false });
    await forTenant(db, 'b').addUser({ id: 'only-b', displayName: 'Bo' });
    expect(await forTenant(db, 'a').getSessionState('only-b')).toBeUndefined();
  });

  it('bumps the session version by 1, only in its account, atomically', async () => {
    const a = forTenant(db, 'a');
    expect(await a.bumpSessionVersion('u1')).toBe(1);
    expect(await a.bumpSessionVersion('u1')).toBe(2);
    expect(await a.bumpSessionVersion('nope')).toBeUndefined();
    expect(await forTenant(db, 'b').bumpSessionVersion('u1')).toBe(1);
    expect(await a.getSessionState('u1')).toEqual({ sv: 2, disabled: false });
    await Promise.all([a.bumpSessionVersion('u1'), a.bumpSessionVersion('u1')]);
    expect((await a.getSessionState('u1'))?.sv).toBe(4);
  });

  it('disabling a user bumps sv in the same write; enabling again keeps the new sv (ADR-019)', async () => {
    const a = forTenant(db, 'a');
    expect(await a.setDisabled('u1', true)).toBe(1);
    expect(await a.getSessionState('u1')).toEqual({ sv: 1, disabled: true });
    expect(await a.setDisabled('u1', false)).toBe(1);
    expect(await a.getSessionState('u1')).toEqual({ sv: 1, disabled: false });
    expect(await a.setDisabled('nope', true)).toBeUndefined();
    expect(await forTenant(db, 'b').getSessionState('u1')).toEqual({ sv: 0, disabled: false });
  });

  it('records a passkey use only in its own account', async () => {
    await forTenant(db, 'b').touchPasskey('c1', 9);
    expect(await forTenant(db, 'a').getPasskey('c1')).toMatchObject({ counter: 0, lastUsedAt: null });
    await forTenant(db, 'a').touchPasskey('c1', 9);
    expect(await forTenant(db, 'a').getPasskey('c1')).toMatchObject({ counter: 9, lastUsedAt: expect.any(Date) });
  });

  it('never moves a passkey counter backwards', async () => {
    const a = forTenant(db, 'a');
    await a.touchPasskey('c1', 9);
    await a.touchPasskey('c1', 4);
    expect((await a.getPasskey('c1'))?.counter).toBe(9);
  });

  it('finds the account of a credential, and nothing else (ADR-021)', async () => {
    expect(await findTenantByPasskeyId(db, 'c1')).toBe('a');
    expect(await findTenantByPasskeyId(db, 'nope')).toBeUndefined();
  });

  it('refuses to be built without a tenant', () => {
    expect(() => forTenant(db, '')).toThrow(/tenantId/);
  });
});
