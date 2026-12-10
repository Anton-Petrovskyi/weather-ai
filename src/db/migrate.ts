// Applies pending SQL migrations from src/db/migrations. Run: `bun run db:migrate` (tsx/Node).
import { pathToFileURL } from 'node:url'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { getEnv } from '@/config/env'
import { createDb } from './client'

export const MIGRATIONS_FOLDER = './src/db/migrations'

export function runMigrations(url: string): void {
  const { db, sqlite } = createDb(url)
  try {
    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
  } finally {
    sqlite.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = getEnv().DATABASE_URL
  runMigrations(url)
  console.log(`✓ migrations applied to ${url}`)
}
