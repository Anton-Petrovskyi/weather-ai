// The "Your places" panel: the user's places and the public ones as display rows, the postcodes
// a new place can use, adding a saved place (checked by core/places/new-place) and deleting one.
// A place is never deleted while a routine (even a paused one) starts or ends there.
import {
  checkNewPlace,
  describeNewPlaceProblem,
  type PlaceDraftInput,
} from '@/core/places/new-place'
import {
  describeAliases,
  describeLocation,
  describePlaceKind,
  describeUsage,
  placeDeletionRefusal,
  postcodeOptionLabel,
} from '@/core/places/place-summary'
import type { PostcodeMap } from '@/core/places/types'
import type { PlacesView, PlaceView, PostcodeOption } from '@/lib/proactive-types'
import { REGIONS } from '@/providers/weather/regions'
import type { ListedPlace, PlaceRepository } from './types'

export function listPlaceViews(
  repo: PlaceRepository,
  userId: string,
  postcodes: PostcodeMap,
): PlacesView {
  const toView = (place: ListedPlace) => toPlaceView(place, postcodes)
  return {
    own: repo.userPlaces(userId).map(toView),
    public: repo.publicPlaces(userId).map(toView),
    postcodes: postcodeOptions(postcodes),
  }
}

/** Throws the reason (a clear one-liner for the panel) when the place can't be saved. */
export function addUserPlace(
  repo: PlaceRepository,
  userId: string,
  draft: PlaceDraftInput,
  postcodes: PostcodeMap,
): void {
  const check = checkNewPlace(draft, repo.userPlaces(userId), postcodes)
  if (check.status !== 'ok') throw new Error(describeNewPlaceProblem(check))
  repo.insertSavedPlace(userId, check.place)
}

/** Refuses another user's, a public or an unknown place, home and work, and places in use. */
export function deleteUserPlace(repo: PlaceRepository, userId: string, placeId: string): void {
  const place = repo.userPlaces(userId).find((own) => own.id === placeId)
  if (place === undefined) throw new Error(`No place "${placeId}" in your places.`)
  const refusal = placeDeletionRefusal(place, place.usedBy)
  if (refusal !== null) throw new Error(refusal)
  if (!repo.deleteSavedPlace(userId, placeId)) throw new Error(`Could not delete ${place.label}.`)
}

function toPlaceView(place: ListedPlace, postcodes: PostcodeMap): PlaceView {
  return {
    id: place.id,
    label: place.label,
    kind: describePlaceKind(place.kind),
    aliases: describeAliases(place.label, place.aliases),
    location: describeLocation(place.postcode, regionName(place.regionId), postcodes),
    usage: describeUsage(place.usedBy),
    deletable: place.kind === 'saved',
  }
}

function postcodeOptions(postcodes: PostcodeMap): PostcodeOption[] {
  return Object.entries(postcodes).map(([code, location]) => ({
    code,
    label: postcodeOptionLabel(code, location.area),
  }))
}

/** "London" for "london"; the id itself for a region the mock doesn't know. */
function regionName(regionId: string): string {
  return REGIONS.find((region) => region.id === regionId)?.name ?? regionId
}
