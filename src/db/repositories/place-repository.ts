// The SQLite-backed PlaceRepository for the "Your places" panel: the user's own places and the
// public ones, each with the names of the user's routines (active or paused) that start or end
// there; inserting a saved place; and deleting one or several of the user's saved places.
import { and, asc, eq, inArray, isNull, type SQL } from 'drizzle-orm'
import type { PlaceKind } from '@/core/places/types'
import type { ListedPlace, PlaceRepository } from '@/engine/types'
import type { Db } from '../client'
import { activities, places, routines } from '../schema'
import { insertSavedPlace } from './saved-places'

type PlaceRow = typeof places.$inferSelect

/** Home and work first: they are the places the chat's "home"/"work" mean. */
const PLACE_KIND_ORDER: readonly PlaceKind[] = ['home', 'work', 'saved', 'public']

export function createPlaceRepository(db: Db): PlaceRepository {
  return {
    userPlaces: (userId) => listPlaces(db, userId, eq(places.userId, userId)),
    publicPlaces: (userId) => listPlaces(db, userId, isNull(places.userId)),
    insertSavedPlace: (userId, place) => insertSavedPlace(db, userId, place),
    deleteSavedPlace: (userId, placeId) => deleteSavedPlace(db, userId, placeId),
    deleteSavedPlaces: (userId, placeIds) => deleteSavedPlaces(db, userId, placeIds),
  }
}

function listPlaces(db: Db, userId: string, where: SQL): ListedPlace[] {
  const rows = db.select().from(places).where(where).orderBy(asc(places.label)).all()
  const routineNames = routineNamesByPlace(db, userId)
  return rows.map((row) => toListedPlace(row, routineNames.get(row.id) ?? [])).sort(byKind)
}

function toListedPlace(row: PlaceRow, usedBy: string[]): ListedPlace {
  return {
    id: row.id,
    label: row.label,
    kind: row.kind,
    aliases: row.aliases,
    postcode: row.postcode,
    regionId: row.regionId,
    usedBy,
  }
}

/** Place id → names of the user's routines that start or end there. */
function routineNamesByPlace(db: Db, userId: string): Map<string, string[]> {
  const rows = db
    .select({ routine: routines, activityName: activities.name })
    .from(routines)
    .innerJoin(activities, eq(routines.activityId, activities.id))
    .where(eq(routines.userId, userId))
    .all()
  const namesByPlace = new Map<string, string[]>()
  for (const { routine, activityName } of rows) {
    const name = routine.name ?? activityName
    for (const placeId of new Set([routine.startPlaceId, routine.endPlaceId])) {
      if (placeId !== null) namesByPlace.set(placeId, [...(namesByPlace.get(placeId) ?? []), name])
    }
  }
  return namesByPlace
}

function deleteSavedPlace(db: Db, userId: string, placeId: string): boolean {
  const owned = and(eq(places.id, placeId), eq(places.userId, userId), eq(places.kind, 'saved'))
  return db.delete(places).where(owned).run().changes === 1
}

/** One statement, so all of them go or none. Ids that aren't the user's saved places are skipped. */
function deleteSavedPlaces(db: Db, userId: string, placeIds: readonly string[]): number {
  if (placeIds.length === 0) return 0
  const owned = and(
    inArray(places.id, [...placeIds]),
    eq(places.userId, userId),
    eq(places.kind, 'saved'),
  )
  return db.delete(places).where(owned).run().changes
}

function byKind(first: ListedPlace, second: ListedPlace): number {
  return PLACE_KIND_ORDER.indexOf(first.kind) - PLACE_KIND_ORDER.indexOf(second.kind)
}
