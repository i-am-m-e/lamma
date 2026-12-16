/** D1's interface over Node's built-in SQLite, with the real migration applied. For tests only. */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import type { D1, D1Statement } from '../src/d1';

// Tests run from the project folder (vitest's root).
const MIGRATION = resolve(process.cwd(), 'worker/migrations/0001_accounts.sql');

export function testDb(): D1 & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(readFileSync(MIGRATION, 'utf8'));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const statement = (sql: string, values: any[]): D1Statement => ({
    bind: (...v) => statement(sql, v),
    first: async <T>() => (raw.prepare(sql).get(...values) as T | undefined) ?? null,
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...values).changes) } }),
    all: async <T>() => ({ results: raw.prepare(sql).all(...values) as T[] }),
  });
  return { raw, prepare: (sql) => statement(sql, []) };
}
