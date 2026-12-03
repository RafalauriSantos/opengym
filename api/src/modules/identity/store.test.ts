import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { forTenant } from '../../db/tenant.js';
import { tenants, users } from '../../db/schema.js';
import { makeSession, parseSession } from './session.js';
import { createSessionStore } from './store.js';

const SECRET = 'x'.repeat(32);
const sign = (tenantId: string, uid: string, sv = 0) =>
  makeSession(SECRET, { tenantId, uid, sv, kind: 'c', ttlMs: 60_000 });

describe('createSessionStore with Postgres', () => {
  let db: ReturnType<typeof drizzle>;
  let store: ReturnType<typeof createSessionStore>;
  beforeEach(async () => {
    db = drizzle(new PGlite());
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../../drizzle', import.meta.url)) });
    await db.insert(tenants).values([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    await forTenant(db, 'a').addUser({ id: 'u1', displayName: 'Ana' });
    await forTenant(db, 'b').addUser({ id: 'u2', displayName: 'Bia' });
    store = createSessionStore(db);
  }, 30000);

  it('accepts a valid token, then rejects it after a version bump', async () => {
    const token = sign('a', 'u1');
    expect(await parseSession(SECRET, token, store)).toMatchObject({ tenantId: 'a', uid: 'u1' });
    await forTenant(db, 'a').bumpSessionVersion('u1');
    expect(await parseSession(SECRET, token, store)).toBeNull();
    expect(await parseSession(SECRET, sign('a', 'u1', 1), store)).not.toBeNull();
  });

  it('rejects the token of a disabled user', async () => {
    const token = sign('a', 'u1');
    await db.update(users).set({ disabled: true }).where(and(eq(users.tenantId, 'a'), eq(users.id, 'u1')));
    expect(await parseSession(SECRET, token, store)).toBeNull();
  });

  it('does not let a token of one tenant reach a user of another', async () => {
    expect(await parseSession(SECRET, sign('a', 'u2'), store)).toBeNull();
    expect(await parseSession(SECRET, sign('b', 'u1'), store)).toBeNull();
    expect(await parseSession(SECRET, sign('b', 'u2'), store)).not.toBeNull();
  });

  it('keeps the same user id in two tenants apart: bumping one does not log out the other', async () => {
    await forTenant(db, 'b').addUser({ id: 'u1', displayName: 'Bruno' });
    await forTenant(db, 'a').bumpSessionVersion('u1');
    expect(await parseSession(SECRET, sign('a', 'u1'), store)).toBeNull();
    expect(await parseSession(SECRET, sign('b', 'u1'), store)).not.toBeNull();
  });
});
