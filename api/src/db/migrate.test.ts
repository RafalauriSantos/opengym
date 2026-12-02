import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createDocStore } from './docstore.js';

// The schema comes from the generated migrations, not from a hand-written copy of the SQL.
describe('migrations', () => {
  it('apply to an empty database and give a working document store', async () => {
    const pg = new PGlite();
    const db = drizzle(pg);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
    const store = createDocStore(db);
    await store.put('db', { users: [] });
    expect(await store.get('db')).toEqual({ users: [] });
  }, 30000); // the first PGlite start is slow on a loaded machine
});
