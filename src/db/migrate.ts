// Applies pending SQL migrations from src/db/migrations. Run: `bun run db:migrate` (tsx/Node).
import { pathToFileURL } from 'node:url'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { getEnv } from '@/config/env'
import { createDb, type Db } from './client'

export const MIGRATIONS_FOLDER = './src/db/migrations'

/** Migrates an open connection (tests use this on an in-memory database). */
export function applyMigrations(db: Db): void {
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
}

export function runMigrations(url: string): void {
  const { db, sqlite } = createDb(url)
  try {
    applyMigrations(db)
  } finally {
    sqlite.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = getEnv().DATABASE_URL
  runMigrations(url)
  console.log(`✓ migrations applied to ${url}`)
}
