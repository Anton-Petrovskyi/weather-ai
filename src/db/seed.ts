// Seeds the demo world: user "Sam" with home (Clapham), work (Shoreditch) and two saved places
// (Clapham Common, London Fields Lido), public places anyone can ask about (Brighton seafront,
// Manchester, Edinburgh), the built-in activities with default thresholds, Sam's own custom
// activities (Soccer, Swimming) and the weekday routines the proactive engine watches.
// Idempotent (onConflictDoNothing). Run: `bun run db:seed`; `demo:reset` reseeds the same.
import { pathToFileURL } from 'node:url'
import { customActivityId } from '@/chat/custom-activity-id'
import { getEnv } from '@/config/env'
import { BUILT_IN_ACTIVITIES, BUILT_IN_ACTIVITY_IDS } from '@/core/activities/built-ins'
import { genericThresholds } from '@/core/activities/generic'
import type { CustomConditions } from '@/core/intent/schema'
import { SEEDED_PLACES } from '@/providers/places/places'
import { createDb, type DbExecutor } from './client'
import { activities, places, routines, users } from './schema'

export const DEMO_USER_ID = 'user-sam'
export const RIDE_HOME_ROUTINE_ID = 'routine-ride-home'

const WEEKDAYS = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'

/** Sam cycles home Shoreditch → Clapham, Mon–Fri 17:00–19:00 (2 hours with stops on the way). */
const RIDE_HOME_ROUTINE = {
  id: RIDE_HOME_ROUTINE_ID,
  userId: DEMO_USER_ID,
  activityId: 'cycling',
  name: 'Ride home',
  rrule: `${WEEKDAYS};BYHOUR=17;BYMINUTE=0`,
  startPlaceId: 'place-shoreditch',
  endPlaceId: 'place-clapham',
  durationMin: 120,
} as const

interface SeededCustomActivity {
  name: string
  keywords: string[]
  conditions: CustomConditions
}

/** Sam's own activities, as if he had confirmed them in the chat: generic scorer, his only. */
const SOCCER: SeededCustomActivity = {
  name: 'Soccer',
  keywords: ['soccer', 'football', 'footie'],
  conditions: { maxRainProb: 0.5, minTempC: 5, maxWindMph: 25, needsDaylight: true },
}
const SWIMMING: SeededCustomActivity = {
  name: 'Swimming',
  keywords: ['swim', 'swimming', 'lido'],
  conditions: { maxRainProb: 0.3, minTempC: 18, maxWindMph: 15, needsDaylight: true },
}

export const SOCCER_ACTIVITY_ID = customActivityId(DEMO_USER_ID, SOCCER.name)
export const SWIMMING_ACTIVITY_ID = customActivityId(DEMO_USER_ID, SWIMMING.name)
export const SOCCER_ROUTINE_ID = 'routine-soccer'
export const SWIM_ROUTINE_ID = 'routine-swim'

/** Soccer on Clapham Common, Mon–Fri 09:00 for 2 hours (one place: no end place). */
const SOCCER_ROUTINE = {
  id: SOCCER_ROUTINE_ID,
  userId: DEMO_USER_ID,
  activityId: SOCCER_ACTIVITY_ID,
  name: 'Soccer',
  rrule: `${WEEKDAYS};BYHOUR=9;BYMINUTE=0`,
  startPlaceId: 'place-clapham-common',
  endPlaceId: null,
  durationMin: 120,
} as const

/** An outdoor swim at London Fields Lido, Mon–Fri 14:00 for 2 hours. */
const SWIM_ROUTINE = {
  id: SWIM_ROUTINE_ID,
  userId: DEMO_USER_ID,
  activityId: SWIMMING_ACTIVITY_ID,
  name: 'Swimming',
  rrule: `${WEEKDAYS};BYHOUR=14;BYMINUTE=0`,
  startPlaceId: 'place-london-fields-lido',
  endPlaceId: null,
  durationMin: 120,
} as const

export const SEEDED_ROUTINE_IDS = [RIDE_HOME_ROUTINE_ID, SOCCER_ROUTINE_ID, SWIM_ROUTINE_ID]

/** Runs in its own transaction (a savepoint when `db` is already a transaction). */
export function seed(db: DbExecutor): void {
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

    for (const activity of [SOCCER, SWIMMING]) insertCustomActivity(tx, activity)

    for (const routine of [RIDE_HOME_ROUTINE, SOCCER_ROUTINE, SWIM_ROUTINE]) {
      tx.insert(routines).values(routine).onConflictDoNothing().run()
    }
  })
}

/** The same row the chat's "save it" writes (src/db/repositories/saved-settings.ts). */
function insertCustomActivity(db: DbExecutor, activity: SeededCustomActivity): void {
  db.insert(activities)
    .values({
      id: customActivityId(DEMO_USER_ID, activity.name),
      name: activity.name,
      scorer: 'generic',
      defaultThresholds: genericThresholds(activity.conditions),
      builtIn: false,
      ownerUserId: DEMO_USER_ID,
      keywords: activity.keywords,
    })
    .onConflictDoNothing()
    .run()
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
