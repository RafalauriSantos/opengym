import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { createChallengeStore } from './challenges';
import { authChallenges } from './schema';

const TTL = 5 * 60_000;

describe('createChallengeStore', () => {
  let db: ReturnType<typeof drizzle>;
  let clock: number;
  let store: ReturnType<typeof createChallengeStore>;
  beforeEach(async () => {
    db = drizzle(new PGlite());
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
    clock = Date.UTC(2030, 0, 1);
    store = createChallengeStore(db, () => clock);
  }, 30000);

  it('gives back what was put, once', async () => {
    const id = await store.put({ challenge: 'abc', kind: 'add', tenantId: 't', userId: 'u', displayName: 'Ana' });
    expect(await store.take(id, 'add')).toEqual({ challenge: 'abc', tenantId: 't', userId: 'u', displayName: 'Ana' });
    expect(await store.take(id, 'add')).toBeNull();
  });

  it('leaves the optional fields null, and every id is different', async () => {
    const a = await store.put({ challenge: 'a', kind: 'login' });
    const b = await store.put({ challenge: 'b', kind: 'login' });
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(b).not.toBe(a);
    expect(await store.take(a, 'login')).toEqual({ challenge: 'a', tenantId: null, userId: null, displayName: null });
  });

  it('only one of two parallel takes wins', async () => {
    const id = await store.put({ challenge: 'abc', kind: 'login' });
    const results = await Promise.all([store.take(id, 'login'), store.take(id, 'login')]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('refuses another kind without using the challenge up', async () => {
    const id = await store.put({ challenge: 'abc', kind: 'login' });
    expect(await store.take(id, 'register')).toBeNull();
    expect(await store.take(id, 'login')).not.toBeNull();
  });

  it('lasts 5 minutes and not a moment more', async () => {
    const a = await store.put({ challenge: 'a', kind: 'login' });
    const b = await store.put({ challenge: 'b', kind: 'login' });
    clock += TTL - 1;
    expect(await store.take(a, 'login')).not.toBeNull();
    clock += 1;
    expect(await store.take(b, 'login')).toBeNull();
  });

  it('put deletes the expired rows and keeps the live ones', async () => {
    await store.put({ challenge: 'old', kind: 'login' });
    clock += 1000;
    await store.put({ challenge: 'live', kind: 'login' });
    clock += TTL - 1000;
    await store.put({ challenge: 'new', kind: 'login' });
    const rows = await db.select().from(authChallenges);
    expect(rows.map(r => r.challenge).sort()).toEqual(['live', 'new']);
  });
});
