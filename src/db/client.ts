// SQLite connection via better-sqlite3 + Drizzle (Node only, never bun:sqlite).
// `createDb(url)` opens a connection; the server keeps one for its lifetime (server/deps.ts).
// No IO happens at import time.
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'
import * as schema from './schema'

export type Db = BetterSQLite3Database<typeof schema>
/** The database or an open transaction on it: writes that must run inside one take this. */
export type DbExecutor = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>

export interface DbHandle {
  db: Db
  sqlite: Database.Database
}

export function createDb(url: string): DbHandle {
  if (url !== ':memory:') mkdirSync(dirname(url), { recursive: true })
  const sqlite = new Database(url)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle({ client: sqlite, schema })
  return { db, sqlite }
}
