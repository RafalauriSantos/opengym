import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDocStore } from './docstore.js';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/pglite/migrator';

async function freshStore() {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  return createDocStore(db);
}

describe('docstore', () => {
  let store: Awaited<ReturnType<typeof freshStore>>;
  beforeEach(async () => { store = await freshStore(); }, 30000); // the first PGlite start is slow under load

  it('returns undefined for a missing key', async () => {
    expect(await store.get('db')).toBeUndefined();
  });

  it('round-trips a nested JSON value', async () => {
    const value = { users: [{ id: 'u1', name: 'Rafa', meta: { tz: 'America/Sao_Paulo', pb: 1.5 } }] };
    await store.put('db', value);
    expect(await store.get('db')).toEqual(value);
  });

  it('overwrites an existing key', async () => {
    await store.put('db', { v: 1 });
    await store.put('db', { v: 2 });
    expect(await store.get('db')).toEqual({ v: 2 });
  });

  it('deletes a key', async () => {
    await store.put('db', { v: 1 });
    await store.delete('db');
    expect(await store.get('db')).toBeUndefined();
  });

  it('lists keys by prefix, treating % and _ as literal characters', async () => {
    await store.put('state:u1', 1);
    await store.put('state:u2', 2);
    await store.put('state_x', 3);   // "_" must not match any character
    await store.put('statez', 4);
    await store.put('100%:a', 5);
    await store.put('100x:b', 6);    // "%" must not match any string
    expect(await store.list('state:')).toEqual(['state:u1', 'state:u2']);
    expect(await store.list('state_')).toEqual(['state_x']);
    expect(await store.list('100%')).toEqual(['100%:a']);
  });

  it('refuses to store undefined, which JSON cannot represent', async () => {
    await expect(store.put('x', undefined)).rejects.toThrow(/undefined/);
    await expect(store.replaceIf('x', undefined, undefined)).rejects.toThrow(/undefined/);
    expect(await store.get('x')).toBeUndefined();
  });

  it('replaceIf writes when the stored value is the one the caller read', async () => {
    await store.put('db', { rev: 1 });
    expect(await store.replaceIf('db', { rev: 1 }, { rev: 2 })).toBe(true);
    expect(await store.get('db')).toEqual({ rev: 2 });
  });

  it('replaceIf refuses when the value changed after the caller read it', async () => {
    await store.put('db', { rev: 1 });
    await store.put('db', { rev: 2 });              // another writer got there first
    expect(await store.replaceIf('db', { rev: 1 }, { rev: 3 })).toBe(false);
    expect(await store.get('db')).toEqual({ rev: 2 });
  });

  it('replaceIf with no previous value writes only when the key is missing', async () => {
    expect(await store.replaceIf('db', undefined, { rev: 1 })).toBe(true);
    expect(await store.replaceIf('db', undefined, { rev: 9 })).toBe(false);
    expect(await store.get('db')).toEqual({ rev: 1 });
  });

  it('of two writers who read the same value, only the first one wins', async () => {
    await store.put('db', { rev: 1 });
    const phone = await store.replaceIf('db', { rev: 1 }, { rev: 2, from: 'phone' });
    const laptop = await store.replaceIf('db', { rev: 1 }, { rev: 2, from: 'laptop' });
    expect([phone, laptop]).toEqual([true, false]);
    expect(await store.get('db')).toEqual({ rev: 2, from: 'phone' });
  });
});
