// Seeds the demo world: user "Sam" with home (Clapham) and work (Shoreditch), public places
// anyone can ask about (Brighton seafront, Manchester, Edinburgh), and the built-in activities
// with default thresholds. Idempotent (onConflictDoNothing).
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

    for (const place of SEEDED_PLACES) {
      // Public places belong to nobody (user_id null); the rest are Sam's.
      const userId = place.kind === 'public' ? null : DEMO_USER_ID
      tx.insert(places)
        .values({ ...place, userId })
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
