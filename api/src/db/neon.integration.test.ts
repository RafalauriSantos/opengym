import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { migrate } from 'drizzle-orm/neon-http/migrator';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createDocStore } from './docstore.js';

// Runs against the Neon test database only. The connection string lives in api/.env.local as
// DATABASE_URL_TEST, which is never committed. Without it the suite is skipped, so CI still passes.
try { process.loadEnvFile('.env.local'); } catch { /* no local file: the suite will skip */ }
const url = process.env.DATABASE_URL_TEST;

describe.skipIf(!url)('Neon test database', () => {
  it('applies the migrations and round-trips a document', async () => {
    const db = drizzle(neon(url!));
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
    const store = createDocStore(db);
    const key = `integration:${Date.now()}`;
    await store.put(key, { ok: true, nested: { n: 1 } });
    expect(await store.get(key)).toEqual({ ok: true, nested: { n: 1 } });
    await store.delete(key);
    expect(await store.get(key)).toBeUndefined();
  }, 60000);
});
