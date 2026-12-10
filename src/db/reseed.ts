// Clears every row and seeds again, keeping the database file. A running server keeps a valid
// connection, so `demo:reset` is safe while `bun run dev` is up. (`db:reset` deletes the file
// instead: the full reset, for when the server is stopped.)
import { createDb, type Db, type DbExecutor } from './client'
import { runMigrations } from './migrate'
import {
  activities,
  activityQuestions,
  feedback,
  messages,
  notifications,
  places,
  routineOfferDismissals,
  routines,
  userActivitySettings,
  users,
} from './schema'
import { seed } from './seed'

/** Children before parents, so no foreign key ever points at a deleted row. */
const TABLES_CHILDREN_FIRST = [
  activityQuestions,
  routineOfferDismissals,
  feedback,
  notifications,
  messages,
  routines,
  userActivitySettings,
  activities,
  places,
  users,
] as const

/**
 * Clears every table and seeds the demo world again in ONE transaction: a failure half-way
 * leaves the old data in place instead of an empty database.
 */
export function reseed(db: Db): void {
  db.transaction((tx) => {
    clearAllRows(tx)
    seed(tx)
  })
}

/** Migrates (a no-op when up to date), then reseeds the database at `url`. */
export function reseedInPlace(url: string): void {
  runMigrations(url)
  const { db, sqlite } = createDb(url)
  try {
    reseed(db)
  } finally {
    sqlite.close()
  }
}

function clearAllRows(db: DbExecutor): void {
  for (const table of TABLES_CHILDREN_FIRST) db.delete(table).run()
}
