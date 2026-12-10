// Resolves the Intent's free-text placeRef ("home", "Brighton", "SW4", "the beach") to one of
// the user's known places. Pure: the places and the postcode map are passed in. Ambiguous
// references come back with candidates so the chat can ask "Which beach did you mean?"; only
// places tagged for the activity are offered (no city centres for the beach).
import type { KnownPlace, PostcodeMap } from './types'

/**
 * Activities that happen somewhere else (no place given does NOT mean "at home"), and the place
 * tag a candidate needs to be offered for them.
 */
export const ACTIVITY_DESTINATION_TAG: Readonly<Record<string, string>> = { beach: 'beach' }

/** Words that name a kind of place, not a place: "Is it good for the beach?". */
const GENERIC_DESTINATION_WORDS = ['beach', 'seaside', 'coast', 'sea']
/** The tag the generic destination words above stand for. */
const GENERIC_DESTINATION_TAG = 'beach'

/** Outward code, optionally followed by the inward code: "SW4", "BN1 2AB", "ec2a1nt". */
const UK_POSTCODE = /^([a-z]{1,2}\d[a-z\d]?)(?: ?\d[a-z]{2})?$/

export type PlaceMatch = 'default' | 'label' | 'alias' | 'postcode' | 'label_start'

export type AmbiguityReason = 'needs_destination' | 'generic_place' | 'several_matches' | 'no_home'

export type PlaceResolution =
  | { status: 'resolved'; place: KnownPlace; matchedBy: PlaceMatch }
  | { status: 'ambiguous'; candidates: KnownPlace[]; reason: AmbiguityReason }
  | { status: 'unknown'; ref: string }

export interface PlaceQuery {
  placeRef: string | null
  activityId: string | null
  places: readonly KnownPlace[]
  postcodes: PostcodeMap
}

export function resolvePlace(query: PlaceQuery): PlaceResolution {
  const ref = normalisePlaceText(query.placeRef ?? '')
  if (ref === '') return defaultPlace(query)
  const exact = exactMatch(ref, query.places)
  if (exact !== null) return exact
  if (isGenericDestination(ref)) {
    return destinationChoice(query.places, GENERIC_DESTINATION_TAG, 'generic_place')
  }
  return postcodeMatch(ref, query) ?? labelStartMatch(ref, query)
}

/** No place given: home, unless the activity happens somewhere else (the beach). */
function defaultPlace(query: PlaceQuery): PlaceResolution {
  const destinationTag = destinationTagFor(query.activityId)
  if (destinationTag !== null) return savedDestination(query.places, destinationTag)
  const home = query.places.find((place) => place.kind === 'home')
  if (home === undefined)
    return { status: 'ambiguous', candidates: [...query.places], reason: 'no_home' }
  return { status: 'resolved', place: home, matchedBy: 'default' }
}

/** The tag a destination needs for this activity, or null if it happens wherever the user is. */
function destinationTagFor(activityId: string | null): string | null {
  if (activityId === null) return null
  return ACTIVITY_DESTINATION_TAG[activityId] ?? null
}

/** A place the user calls "the beach" answers it; otherwise ask which one. */
function savedDestination(places: readonly KnownPlace[], tag: string): PlaceResolution {
  const beachPlace = places.find((place) => place.aliases.some(isGenericDestination))
  if (beachPlace !== undefined) return { status: 'resolved', place: beachPlace, matchedBy: 'alias' }
  return destinationChoice(places, tag, 'needs_destination')
}

/** The user's saved places plus public ones (e.g. Brighton seafront) tagged for the trip. */
function destinationChoice(
  places: readonly KnownPlace[],
  tag: string,
  reason: AmbiguityReason,
): PlaceResolution {
  const candidates = places.filter(
    (place) => (place.kind === 'saved' || place.kind === 'public') && place.tags.includes(tag),
  )
  return { status: 'ambiguous', candidates, reason }
}

function exactMatch(ref: string, places: readonly KnownPlace[]): PlaceResolution | null {
  const byLabel = places.find((place) => normalisePlaceText(place.label) === ref)
  if (byLabel !== undefined) return { status: 'resolved', place: byLabel, matchedBy: 'label' }
  const byAlias = places.find((place) => place.aliases.map(normalisePlaceText).includes(ref))
  if (byAlias !== undefined) return { status: 'resolved', place: byAlias, matchedBy: 'alias' }
  return null
}

function isGenericDestination(text: string): boolean {
  const withoutArticle = normalisePlaceText(text).replace(/^the /, '')
  return GENERIC_DESTINATION_WORDS.includes(withoutArticle)
}

/**
 * A postcode is not one of the user's places, so it becomes an ad-hoc place with id
 * "postcode:SW4" (not a db row: check matchedBy before saving it anywhere).
 */
function postcodeMatch(ref: string, query: PlaceQuery): PlaceResolution | null {
  const outwardCode = UK_POSTCODE.exec(ref)?.[1]?.toUpperCase()
  if (outwardCode === undefined) return null
  const location = query.postcodes[outwardCode]
  if (location === undefined) return unknownPlace(query)
  const place: KnownPlace = {
    id: `postcode:${outwardCode}`,
    label: outwardCode,
    aliases: [],
    tags: [],
    kind: 'public',
    ...location,
  }
  return { status: 'resolved', place, matchedBy: 'postcode' }
}

/** "Brighton" for "Brighton seafront": fine if only one label starts with it. */
function labelStartMatch(ref: string, query: PlaceQuery): PlaceResolution {
  const matches = query.places.filter((place) =>
    `${normalisePlaceText(place.label)} `.startsWith(`${ref} `),
  )
  const [onlyMatch] = matches
  if (matches.length === 1 && onlyMatch !== undefined) {
    return { status: 'resolved', place: onlyMatch, matchedBy: 'label_start' }
  }
  if (matches.length > 1)
    return { status: 'ambiguous', candidates: matches, reason: 'several_matches' }
  return unknownPlace(query)
}

function unknownPlace(query: PlaceQuery): PlaceResolution {
  return { status: 'unknown', ref: query.placeRef?.trim() ?? '' }
}

/** Lower case, punctuation as spaces, single spaces: "  St. Ives " → "st ives". */
function normalisePlaceText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
