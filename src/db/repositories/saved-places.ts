// Inserts a `saved` place for a user: from the chat (after a Yes on "Save "Gym" at SE1?") or
// from the places panel. The location always comes from the local postcode map (NewPlaceSpec),
// never from a geocoding service.
import { randomUUID } from 'node:crypto'
import type { NewPlaceSpec } from '@/core/places/new-place'
import type { DbExecutor } from '../client'
import { places } from '../schema'

/** Returns the new place's id. */
export function insertSavedPlace(db: DbExecutor, userId: string, place: NewPlaceSpec): string {
  const id = `place-${randomUUID()}`
  db.insert(places)
    .values({
      id,
      userId,
      label: place.label,
      kind: 'saved',
      aliases: place.aliases,
      tags: [],
      lat: place.lat,
      lon: place.lon,
      regionId: place.regionId,
      postcode: place.postcode,
    })
    .run()
  return id
}
