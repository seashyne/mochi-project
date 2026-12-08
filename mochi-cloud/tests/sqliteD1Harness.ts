// Real in-memory SQLite D1 harness using Node built-in node:sqlite and actual D1 migrations.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

interface SqliteStatement {
  all(...params: unknown[]): Record<string, unknown>[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => SqliteDatabase;
};

function normalizeBindParam(value: unknown): string | number | bigint | null | Uint8Array {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  return String(value);
}

export function createMigratedSqliteD1(): { db: D1Database; close: () => void } {
  const sqlite = new DatabaseSync(':memory:');
  const migrationsDir = path.resolve(import.meta.dirname, '..', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlite.exec(sql);
  }

  function makeStmt(sql: string, bound: unknown[] = []): D1PreparedStatement {
    const stmt: D1PreparedStatement = {
      bind(...values: unknown[]) {
        return makeStmt(sql, values.map(normalizeBindParam));
      },
      async first<T = unknown>(colName?: string): Promise<T | null> {
        const compiled = sqlite.prepare(sql);
        const row = compiled.get(...(bound as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] ?? null) as T | null;
        return row as unknown as T;
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const compiled = sqlite.prepare(sql);
        const info = compiled.run(...(bound as never[]));
        return {
          results: [] as T[],
          success: true,
          meta: {
            duration: 0,
            changes: Number(info.changes),
            last_row_id: Number(info.lastInsertRowid),
            served_by: 'sqlite-harness',
            internal_stats: null,
            size_after: 0,
            rows_read: 0,
            rows_written: Number(info.changes),
            changed_db: Number(info.changes) > 0
          }
        };
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const compiled = sqlite.prepare(sql);
        const rows = compiled.all(...(bound as never[]));
        return {
          results: rows as unknown as T[],
          success: true,
          meta: {
            duration: 0,
            changes: 0,
            last_row_id: 0,
            served_by: 'sqlite-harness',
            internal_stats: null,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            changed_db: false
          }
        };
      },
      raw: (async () => {
        const compiled = sqlite.prepare(sql);
        const rows = compiled.all(...(bound as never[]));
        return rows.map((row) => Object.values(row));
      }) as D1PreparedStatement['raw']
    };
    return stmt;
  }

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const out: D1Result<T>[] = [];
      for (const stmt of statements) {
        out.push(await stmt.run<T>());
      }
      return out;
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    }
  } as unknown as D1Database;

  return { db, close: () => sqlite.close() };
}
