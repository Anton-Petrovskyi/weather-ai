// "Your places" panel server functions for the demo user: list places (own + public, plus the
// postcodes a new place may use), add a saved place and delete one. Another user's place, a
// public place, home/work or an unknown id is refused with an error.
// Input schemas sit inside .validator() so the client build drops them (and zod).
// Thin handlers: the logic lives in src/engine/places.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { DEMO_USER_ID } from '@/db/seed'
import { addUserPlace, deleteUserPlace, listPlaceViews } from '@/engine/places'
import type { PlacesView } from '@/lib/proactive-types'
import { getProactiveDeps } from './deps'

/**
 * A loose guard only: the name rules (non-empty, at most 40 characters, not already used) are
 * checked in core/places/new-place.ts, whose messages are clearer than a schema error.
 */
const MAX_INPUT_LENGTH = 200

export const getPlaces = createServerFn({ method: 'GET' }).handler(
  async (): Promise<PlacesView> => {
    const { places, postcodes } = getProactiveDeps()
    return listPlaceViews(places, DEMO_USER_ID, postcodes)
  },
)

export const addPlace = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().max(MAX_INPUT_LENGTH),
      postcode: z.string().max(MAX_INPUT_LENGTH),
    }),
  )
  .handler(async ({ data }): Promise<void> => {
    const { places, postcodes } = getProactiveDeps()
    addUserPlace(places, DEMO_USER_ID, data, postcodes)
  })

export const deletePlace = createServerFn({ method: 'POST' })
  .validator(z.object({ placeId: z.string().min(1) }))
  .handler(async ({ data }): Promise<void> => {
    deleteUserPlace(getProactiveDeps().places, DEMO_USER_ID, data.placeId)
  })
