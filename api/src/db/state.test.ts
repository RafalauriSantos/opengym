import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDocStore } from './docstore.js';
import { loadDb, loadState, saveDb, saveState, saveStateIf } from './state.js';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/pglite/migrator';

async function freshStore() {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  return createDocStore(db);
}

describe('db and per-user state', () => {
  let store: Awaited<ReturnType<typeof freshStore>>;
  beforeEach(async () => { store = await freshStore(); }, 30000); // the first PGlite start is slow under load

  it('loadDb returns the fallback when nothing was saved yet', async () => {
    expect(await loadDb(store, { users: [] })).toEqual({ users: [] });
  });

  it('saveDb then loadDb returns the saved database', async () => {
    await saveDb(store, { users: [{ id: 'u1' }] });
    expect(await loadDb(store, { users: [] })).toEqual({ users: [{ id: 'u1' }] });
  });

  it('keeps each user state apart', async () => {
    await saveState(store, 'u1', { routines: ['push'] });
    await saveState(store, 'u2', { routines: ['legs'] });
    expect(await loadState(store, 'u1', null)).toEqual({ routines: ['push'] });
    expect(await loadState(store, 'u2', null)).toEqual({ routines: ['legs'] });
  });

  it('loadState returns the fallback for a user with no state', async () => {
    expect(await loadState(store, 'nobody', { routines: [] })).toEqual({ routines: [] });
  });

  it('saveState overwrites the state saved before', async () => {
    await saveState(store, 'u1', { routines: ['push'] });
    await saveState(store, 'u1', { routines: ['legs'] });
    expect(await loadState(store, 'u1', null)).toEqual({ routines: ['legs'] });
  });

  it('keeps falsy saved values instead of replacing them with the fallback', async () => {
    await saveState(store, 'u1', null);
    expect(await loadState(store, 'u1', { fallback: true })).toBeNull();
    await saveState(store, 'u2', 0);
    expect(await loadState(store, 'u2', 99)).toBe(0);
    await saveState(store, 'u3', false);
    expect(await loadState(store, 'u3', true)).toBe(false);
  });

  it('saveStateIf refuses a stale write from a device that read an older state', async () => {
    await saveState(store, 'u1', { rev: 1 });
    expect(await saveStateIf(store, 'u1', { rev: 1 }, { rev: 2 })).toBe(true);
    expect(await saveStateIf(store, 'u1', { rev: 1 }, { rev: 2, late: true })).toBe(false);
    expect(await loadState(store, 'u1', null)).toEqual({ rev: 2 });
  });

  it('the database record and a user state never share a key', async () => {
    await saveDb(store, { users: ['from-db'] });
    await saveState(store, 'db', { from: 'state' });
    expect(await loadDb(store, null)).toEqual({ users: ['from-db'] });
    expect(await loadState(store, 'db', null)).toEqual({ from: 'state' });
  });
});
