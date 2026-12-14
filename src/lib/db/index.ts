import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MIGRATIONS } from "./schema";

/**
 * A very small, synchronous wrapper around Node's built-in `node:sqlite`.
 *
 * Quasar deliberately avoids a native database dependency: `node:sqlite`
 * ships with Node 22+, works on every platform without a compiler, and gives
 * us the synchronous API this codebase was written against. The wrapper keeps
 * the `prepare().get/all/run`, `exec`, `pragma`, and `transaction` surface
 * familiar from better-sqlite3 so the rest of the app stays honest SQL.
 */
export type RunResult = {
  changes: number | bigint;
  lastInsertRowid: number | bigint;
};

export interface PreparedStatement {
  run(...params: unknown[]): RunResult;
  get<T = Record<string, unknown>>(...params: unknown[]): T | undefined;
  all<T = Record<string, unknown>>(...params: unknown[]): T[];
}

export interface TransactionRunner<T> {
  (): T;
  immediate(): T;
  deferred(): T;
  exclusive(): T;
}

export interface DB {
  prepare(sql: string): PreparedStatement;
  exec(sql: string): void;
  pragma(sql: string): void;
  transaction<T>(fn: () => T): TransactionRunner<T>;
  close(): void;
}

function toPlainRow<T>(row: T): T {
  // node:sqlite returns null-prototype objects. Plain objects are safer for
  // React Server Component serialization and JSON responses.
  if (row && typeof row === "object") return { ...(row as Record<string, unknown>) } as T;
  return row;
}

function wrapStatement(raw: ReturnType<DatabaseSync["prepare"]>): PreparedStatement {
  return {
    run(...params: unknown[]): RunResult {
      return raw.run(...(params as never[])) as RunResult;
    },
    get<T = Record<string, unknown>>(...params: unknown[]): T | undefined {
      const row = raw.get(...(params as never[])) as T | undefined;
      return row === undefined ? undefined : toPlainRow(row);
    },
    all<T = Record<string, unknown>>(...params: unknown[]): T[] {
      return (raw.all(...(params as never[])) as T[]).map(toPlainRow);
    },
  };
}

class SqliteDb implements DB {
  private readonly raw: DatabaseSync;
  private depth = 0;

  constructor(filename: string) {
    if (filename !== ":memory:") {
      fs.mkdirSync(path.dirname(filename), { recursive: true });
    }
    this.raw = new DatabaseSync(filename, { enableForeignKeyConstraints: true });
    this.raw.exec("PRAGMA busy_timeout = 5000");
    if (filename !== ":memory:") {
      this.raw.exec("PRAGMA journal_mode = WAL");
      this.raw.exec("PRAGMA synchronous = NORMAL");
    }
  }

  prepare(sql: string): PreparedStatement {
    return wrapStatement(this.raw.prepare(sql));
  }

  exec(sql: string): void {
    this.raw.exec(sql);
  }

  pragma(sql: string): void {
    this.raw.exec(`PRAGMA ${sql}`);
  }

  transaction<T>(fn: () => T): TransactionRunner<T> {
    const runner = (() => this.runWithMode(fn, "DEFERRED")) as TransactionRunner<T>;
    runner.immediate = () => this.runWithMode(fn, "IMMEDIATE");
    runner.deferred = () => this.runWithMode(fn, "DEFERRED");
    runner.exclusive = () => this.runWithMode(fn, "EXCLUSIVE");
    return runner;
  }

  private runWithMode<T>(fn: () => T, mode: "DEFERRED" | "IMMEDIATE" | "EXCLUSIVE"): T {
    const outer = this.depth === 0;
    const savepoint = `quasar_sp_${this.depth}`;
    this.raw.exec(outer ? `BEGIN ${mode}` : `SAVEPOINT ${savepoint}`);
    this.depth += 1;
    try {
      const result = fn();
      if (result instanceof Promise) {
        throw new Error("Transactions must be synchronous.");
      }
      if (outer) this.raw.exec("COMMIT");
      else this.raw.exec(`RELEASE ${savepoint}`);
      return result;
    } catch (error) {
      if (outer) this.raw.exec("ROLLBACK");
      else {
        this.raw.exec(`ROLLBACK TO ${savepoint}`);
        this.raw.exec(`RELEASE ${savepoint}`);
      }
      throw error;
    } finally {
      this.depth -= 1;
    }
  }

  close(): void {
    this.raw.close();
  }
}

let singleton: DB | null = null;

function resolveDatabasePath(): string {
  const configured = process.env.DATABASE_PATH?.trim();
  if (!configured) return path.join(process.cwd(), "data", "quasar.db");
  if (configured === ":memory:") return configured;
  return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
}

export function migrateDb(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);
  const applied = new Set(
    db.prepare("SELECT version FROM schema_migrations").all().map((r) => (r as { version: number }).version),
  );
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    const run = db.transaction(() => {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (version) VALUES (?)").run(migration.version);
    });
    run();
  }
}

export function openDb(filename: string): DB {
  const db = new SqliteDb(filename);
  migrateDb(db);
  return db;
}

export function getDb(): DB {
  if (!singleton) {
    singleton = openDb(resolveDatabasePath());
  }
  return singleton;
}

/** Test helper: a fresh in-memory database with the full schema applied. */
export function createTestDb(): DB {
  return openDb(":memory:");
}

export function closeDb(): void {
  singleton?.close();
  singleton = null;
}

export function databasePath(): string {
  return resolveDatabasePath();
}
