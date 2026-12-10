// Loads the active routines (or all of a user's, paused too) with their places and display names
// resolved, for the engine. Plain engine types out.
import { and, eq, type SQL } from 'drizzle-orm'
import { routeLabel, routePhrase, routineLabel } from '@/core/routines/routine-label'
import type { PlacePoint, UserRoutine, WatchedRoutine } from '@/engine/types'
import type { Db } from '../client'
import { activities, places, routines } from '../schema'

type RoutineRow = typeof routines.$inferSelect
type PlaceRow = typeof places.$inferSelect

export function loadActiveRoutines(db: Db): WatchedRoutine[] {
  return loadRoutines(db, eq(routines.active, true))
}

/** All the user's routines, active and paused, each with its `active` flag. */
export function loadUserRoutines(db: Db, userId: string): UserRoutine[] {
  return loadRoutines(db, eq(routines.userId, userId))
}

function loadRoutines(db: Db, where: SQL | undefined): UserRoutine[] {
  const rows = db
    .select({ routine: routines, activityName: activities.name })
    .from(routines)
    .innerJoin(activities, eq(routines.activityId, activities.id))
    .where(and(where))
    .all()
  const placesById = loadPlacesById(db)
  return rows.map((row) => ({
    ...toWatchedRoutine(row.routine, row.activityName, placesById),
    active: row.routine.active,
  }))
}

export function loadPlacesById(db: Db): Map<string, PlaceRow> {
  return new Map(
    db
      .select()
      .from(places)
      .all()
      .map((place) => [place.id, place]),
  )
}

function toWatchedRoutine(
  row: RoutineRow,
  activityName: string,
  placesById: Map<string, PlaceRow>,
): WatchedRoutine {
  const start = placePoint(placesById, row.startPlaceId)
  const end = row.endPlaceId === null ? start : placePoint(placesById, row.endPlaceId)
  const name = row.name ?? activityName
  const endLabel = row.endPlaceId === null ? null : end.label
  const route = routeLabel(start.label, endLabel)
  return {
    id: row.id,
    userId: row.userId,
    activityId: row.activityId,
    activityName,
    name,
    rrule: row.rrule,
    durationMin: row.durationMin,
    start,
    end,
    route,
    routePhrase: routePhrase(start.label, endLabel),
    label: routineLabel(name, route),
  }
}

function placePoint(placesById: Map<string, PlaceRow>, placeId: string): PlacePoint {
  const place = placesById.get(placeId)
  if (place === undefined) throw new Error(`Routine references unknown place ${placeId}`)
  return { label: place.label, lat: place.lat, lon: place.lon }
}
