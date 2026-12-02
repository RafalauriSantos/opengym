import { and, eq, like, sql } from 'drizzle-orm';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { documents } from './schema.js';

export interface DocStore {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  /**
   * Writes `value` only if the stored value is still `previous` (undefined means "no record yet").
   * Returns false, and writes nothing, when another writer changed it first.
   */
  replaceIf(key: string, previous: unknown, value: unknown): Promise<boolean>;
  delete(key: string): Promise<void>;
  /** Keys that start with `prefix`. `%` and `_` in the prefix match themselves. */
  list(prefix: string): Promise<string[]>;
}

// Any Drizzle Postgres database: PGlite in tests, Neon in production.
type Db = PgDatabase<any, any, any>;

// JSON null must be stored as the jsonb value 'null', not as SQL NULL (which the NOT NULL column
// rejects), so the value is serialised here and cast explicitly. undefined has no JSON form.
const jsonOf = (value: unknown) => {
  if (value === undefined) throw new Error('cannot store undefined: JSON has no such value');
  return sql`${JSON.stringify(value)}::jsonb`;
};

export function createDocStore(db: Db): DocStore {
  return {
    async get<T = unknown>(key: string) {
      const rows = await db.select({ value: documents.value }).from(documents).where(eq(documents.key, key)).limit(1);
      return rows.length ? (rows[0]!.value as T) : undefined;
    },

    async put(key, value) {
      const json = jsonOf(value);
      await db
        .insert(documents)
        .values({ key, value: json, updatedAt: sql`now()` })
        .onConflictDoUpdate({ target: documents.key, set: { value: json, updatedAt: sql`now()` } });
    },

    async replaceIf(key, previous, value) {
      const json = jsonOf(value);
      if (previous === undefined) {
        const rows = await db
          .insert(documents)
          .values({ key, value: json, updatedAt: sql`now()` })
          .onConflictDoNothing()
          .returning({ key: documents.key });
        return rows.length === 1;
      }
      const rows = await db
        .update(documents)
        .set({ value: json, updatedAt: sql`now()` })
        .where(and(eq(documents.key, key), sql`${documents.value} = ${JSON.stringify(previous)}::jsonb`))
        .returning({ key: documents.key });
      return rows.length === 1;
    },

    async delete(key) {
      await db.delete(documents).where(eq(documents.key, key));
    },

    async list(prefix) {
      const escaped = prefix.replace(/[\\%_]/g, '\\$&');
      const rows = await db
        .select({ key: documents.key })
        .from(documents)
        .where(like(documents.key, `${escaped}%`))
        .orderBy(documents.key);
      return rows.map(r => r.key);
    },
  };
}
