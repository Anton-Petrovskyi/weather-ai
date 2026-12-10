// Clears every row and seeds again, keeping the database file. A running server keeps a valid
// connection, so `demo:reset` is safe while `bun run dev` is up. (`db:reset` deletes the file
// instead: the full reset, for when the server is stopped.)
import { createDb, type Db } from './client'
import { runMigrations } from './migrate'
import {
  activities,
  feedback,
  messages,
  notifications,
  places,
  routines,
  userActivitySettings,
  users,
} from './schema'
import { seed } from './seed'

/** Children before parents, so no foreign key ever points at a deleted row. */
const TABLES_CHILDREN_FIRST = [
  feedback,
  notifications,
  messages,
  routines,
  userActivitySettings,
  activities,
  places,
  users,
] as const

export function clearAllRows(db: Db): void {
  db.transaction((tx) => {
    for (const table of TABLES_CHILDREN_FIRST) tx.delete(table).run()
  })
}

/** Migrates (a no-op when up to date), clears every table and seeds the demo world again. */
export function reseedInPlace(url: string): void {
  runMigrations(url)
  const { db, sqlite } = createDb(url)
  try {
    clearAllRows(db)
    seed(db)
  } finally {
    sqlite.close()
  }
}
