// SQLite connection via better-sqlite3 + Drizzle (Node only, never bun:sqlite).
// `createDb(url)` opens a connection; `getDb()` is a lazy process-wide singleton from env.
// No IO happens at import time.
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3'
import { getEnv } from '@/config/env'
import * as schema from './schema'

export type Db = BetterSQLite3Database<typeof schema>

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

let handle: DbHandle | undefined

export function getDb(): Db {
  handle ??= createDb(getEnv().DATABASE_URL)
  return handle.db
}
