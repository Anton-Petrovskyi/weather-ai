// Loads what the chat needs to know about a user in one go: their places (plus public ones),
// the activities they can ask about (built-ins + their own custom ones) and their threshold
// overrides, and their routines. Rows are mapped to plain chat/core types here, so no Drizzle type leaves src/db.
import { eq, isNull, or } from 'drizzle-orm'
import type { ChatActivity, ChatRoutine, UserContext } from '@/chat/types'
import { BUILT_IN_ACTIVITIES, BUILT_IN_ACTIVITY_IDS } from '@/core/activities/built-ins'
import { GENERIC_DEFAULTS } from '@/core/activities/generic'
import { mergeThresholds, type ThresholdOverrides } from '@/core/activities/thresholds'
import type { KnownPlace, PlaceKind } from '@/core/places/types'
import type { Db } from '../client'
import { activities, places, routines, userActivitySettings, users } from '../schema'

/** Home and work first: they are the defaults and the most likely answers. */
const PLACE_KIND_ORDER: readonly PlaceKind[] = ['home', 'work', 'saved', 'public']

export function loadUserContext(db: Db, userId: string): UserContext {
  const user = db.select().from(users).where(eq(users.id, userId)).get()
  if (user === undefined) throw new Error(`Unknown user: ${userId}`)
  return {
    user: { id: user.id, name: user.name },
    places: loadPlaces(db, userId),
    activities: [...builtInActivities(), ...loadCustomActivities(db, userId)],
    overridesByActivity: loadOverrides(db, userId),
    routines: loadChatRoutines(db, userId),
  }
}

/** Active and paused alike: a paused routine can still be resumed or changed in the chat. */
function loadChatRoutines(db: Db, userId: string): ChatRoutine[] {
  return db
    .select({ routine: routines, activityName: activities.name })
    .from(routines)
    .innerJoin(activities, eq(routines.activityId, activities.id))
    .where(eq(routines.userId, userId))
    .all()
    .map(({ routine, activityName }) => ({
      id: routine.id,
      name: routine.name ?? activityName,
      activityId: routine.activityId,
      rrule: routine.rrule,
      durationMin: routine.durationMin,
      startPlaceId: routine.startPlaceId,
      endPlaceId: routine.endPlaceId,
      active: routine.active,
    }))
}

/** Just the activities and overrides: what the engine needs per routine, without the rest. */
export function loadActivityContext(
  db: Db,
  userId: string,
): Pick<UserContext, 'activities' | 'overridesByActivity'> {
  return {
    activities: [...builtInActivities(), ...loadCustomActivities(db, userId)],
    overridesByActivity: loadOverrides(db, userId),
  }
}

function loadPlaces(db: Db, userId: string): KnownPlace[] {
  const rows = db
    .select()
    .from(places)
    .where(or(eq(places.userId, userId), isNull(places.userId)))
    .all()
  const known = rows.map(
    (row): KnownPlace => ({
      id: row.id,
      label: row.label,
      aliases: row.aliases,
      tags: row.tags,
      lat: row.lat,
      lon: row.lon,
      regionId: row.regionId,
      kind: row.kind,
    }),
  )
  return known.sort(
    (first, second) => PLACE_KIND_ORDER.indexOf(first.kind) - PLACE_KIND_ORDER.indexOf(second.kind),
  )
}

/** Built-ins come from code (the source of truth for their scorer and defaults). */
function builtInActivities(): ChatActivity[] {
  return BUILT_IN_ACTIVITY_IDS.map((id) => {
    const activity = BUILT_IN_ACTIVITIES[id]
    return {
      id,
      name: activity.name,
      scorer: activity.scorer,
      defaults: activity.defaults,
      builtIn: true,
      keywords: [],
    }
  })
}

function loadCustomActivities(db: Db, userId: string): ChatActivity[] {
  const rows = db.select().from(activities).where(eq(activities.ownerUserId, userId)).all()
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    scorer: row.scorer,
    // Stored thresholds may predate a field: fill any gap from the generic defaults.
    defaults: mergeThresholds(GENERIC_DEFAULTS, row.defaultThresholds),
    builtIn: false,
    keywords: row.keywords,
  }))
}

function loadOverrides(db: Db, userId: string): Record<string, ThresholdOverrides> {
  const rows = db
    .select()
    .from(userActivitySettings)
    .where(eq(userActivitySettings.userId, userId))
    .all()
  return Object.fromEntries(rows.map((row) => [row.activityId, row.overrides]))
}
