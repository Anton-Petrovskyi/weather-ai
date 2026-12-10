// Seeds the demo world: user "Sam", home (Clapham) and work (Shoreditch) places,
// and the built-in activities with default thresholds. Idempotent (onConflictDoNothing).
// Run: `bun run db:seed`. Routines are added later via chat / features.
import { pathToFileURL } from 'node:url'
import { getEnv } from '@/config/env'
import { BUILT_IN_ACTIVITIES, BUILT_IN_ACTIVITY_IDS } from '@/core/activities/built-ins'
import { SEEDED_PLACES } from '@/providers/places/places'
import { createDb, type Db } from './client'
import { activities, places, users } from './schema'

export const DEMO_USER_ID = 'user-sam'

export function seed(db: Db): void {
  db.transaction((tx) => {
    tx.insert(users)
      .values({ id: DEMO_USER_ID, name: 'Sam', tz: 'Europe/London', homePlaceId: 'place-clapham' })
      .onConflictDoNothing()
      .run()

    const sam = new Set(['place-clapham', 'place-shoreditch'])
    for (const p of SEEDED_PLACES) {
      tx.insert(places)
        .values({ ...p, userId: sam.has(p.id) ? DEMO_USER_ID : null })
        .onConflictDoNothing()
        .run()
    }

    for (const id of BUILT_IN_ACTIVITY_IDS) {
      const a = BUILT_IN_ACTIVITIES[id]
      tx.insert(activities)
        .values({
          id,
          name: a.name,
          scorer: a.scorer,
          defaultThresholds: a.defaults,
          builtIn: true,
          ownerUserId: null,
        })
        .onConflictDoNothing()
        .run()
    }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = getEnv().DATABASE_URL
  const { db, sqlite } = createDb(url)
  try {
    seed(db)
    console.log(`✓ seeded ${url}`)
  } finally {
    sqlite.close()
  }
}
