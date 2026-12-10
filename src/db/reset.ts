// Drops the local database (file + -wal/-shm), re-runs migrations and seeds.
// Run: `bun run db:reset`. Also used by scripts/demo-reset.ts.
import { rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { getEnv } from '@/config/env'
import { createDb } from './client'
import { runMigrations } from './migrate'
import { seed } from './seed'

export function resetDb(url = getEnv().DATABASE_URL): void {
  if (url === ':memory:') throw new Error('resetDb: refusing to reset an in-memory database')
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${url}${suffix}`, { force: true })
  runMigrations(url)
  const { db, sqlite } = createDb(url)
  try {
    seed(db)
  } finally {
    sqlite.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = getEnv().DATABASE_URL
  resetDb(url)
  console.log(`✓ database reset: ${url} (migrated + seeded)`)
}
