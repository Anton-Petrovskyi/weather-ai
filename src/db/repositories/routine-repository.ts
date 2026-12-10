// The SQLite-backed RoutineRepository for the "Your routines" panel: all of a user's routines
// (active and paused) with places, activity name and alert settings; pause/resume (the
// `active` flag); and delete (one routine or all of them: the demo's "Clear routines"), which
// also removes the routines' past alerts and their feedback.
import { and, eq, inArray } from 'drizzle-orm'
import type { NamedPlace } from '@/core/routines/routine-summary'
import type { ListedRoutine, RoutineRepository } from '@/engine/types'
import type { Db, DbExecutor } from '../client'
import { activities, feedback, notifications, type places, routines } from '../schema'
import { loadRoutineContext } from './routine-context'
import { loadPlacesById } from './routines'

type RoutineRow = typeof routines.$inferSelect
type PlaceRow = typeof places.$inferSelect

export function createRoutineRepository(db: Db): RoutineRepository {
  return {
    userRoutines: (userId) => loadListedRoutines(db, userId),
    setRoutineActive: (userId, routineId, active) =>
      setRoutineActive(db, userId, routineId, active),
    deleteRoutine: (userId, routineId) =>
      db.transaction((tx) => deleteRoutineWithHistory(tx, userId, routineId)),
    deleteAllRoutines: (userId) => db.transaction((tx) => deleteAllRoutinesWithHistory(tx, userId)),
  }
}

function loadListedRoutines(db: Db, userId: string): ListedRoutine[] {
  const rows = db
    .select({ routine: routines, activityName: activities.name })
    .from(routines)
    .innerJoin(activities, eq(routines.activityId, activities.id))
    .where(eq(routines.userId, userId))
    .all()
  const placesById = loadPlacesById(db)
  return rows.map((row) => toListedRoutine(db, row.routine, row.activityName, placesById))
}

function toListedRoutine(
  db: Db,
  row: RoutineRow,
  activityName: string,
  placesById: Map<string, PlaceRow>,
): ListedRoutine {
  return {
    ...loadRoutineContext(db, row),
    id: row.id,
    name: row.name ?? activityName,
    activityName,
    active: row.active,
    rrule: row.rrule,
    durationMin: row.durationMin,
    start: namedPlace(placesById, row.startPlaceId),
    end: row.endPlaceId === null ? null : namedPlace(placesById, row.endPlaceId),
  }
}

function namedPlace(placesById: Map<string, PlaceRow>, placeId: string): NamedPlace {
  const place = placesById.get(placeId)
  if (place === undefined) throw new Error(`Routine references unknown place ${placeId}`)
  return { label: place.label, kind: place.kind }
}

function setRoutineActive(db: Db, userId: string, routineId: string, active: boolean): boolean {
  const result = db.update(routines).set({ active }).where(ownedRoutine(userId, routineId)).run()
  return result.changes === 1
}

/** Feedback first, then notifications, then the routine: nothing is left pointing at a gone row. */
export function deleteRoutineWithHistory(
  db: DbExecutor,
  userId: string,
  routineId: string,
): boolean {
  const owned = db.select().from(routines).where(ownedRoutine(userId, routineId)).get()
  if (owned === undefined) return false
  const notificationIds = db
    .select({ id: notifications.id })
    .from(notifications)
    .where(eq(notifications.routineId, routineId))
    .all()
    .map((row) => row.id)
  db.delete(feedback).where(inArray(feedback.notificationId, notificationIds)).run()
  db.delete(notifications).where(eq(notifications.routineId, routineId)).run()
  db.delete(routines).where(eq(routines.id, routineId)).run()
  return true
}

/** Active and paused alike; returns how many went. */
function deleteAllRoutinesWithHistory(db: DbExecutor, userId: string): number {
  const routineIds = db
    .select({ id: routines.id })
    .from(routines)
    .where(eq(routines.userId, userId))
    .all()
    .map((row) => row.id)
  for (const routineId of routineIds) deleteRoutineWithHistory(db, userId, routineId)
  return routineIds.length
}

function ownedRoutine(userId: string, routineId: string) {
  return and(eq(routines.id, routineId), eq(routines.userId, userId))
}
