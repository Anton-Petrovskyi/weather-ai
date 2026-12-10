// Checks a place the user wants to save ("Gym" at "SE1") before anything is written: a usable
// name, no clash with the names the user already uses for a place, and a postcode the local
// postcode map knows (no geocoding: an unknown code cannot be saved). Pure; the user's places
// and the map are passed in. Used by the places panel and the chat's save_place flow.
import { parsePostcode } from './postcode'
import type { KnownPlace, PostcodeMap } from './types'

export const MAX_PLACE_NAME_LENGTH = 40
/** How many known postcodes to suggest after an unknown one. */
const POSTCODE_EXAMPLE_COUNT = 6
/** "my gym" and "the gym" are the gym. */
const LEADING_ARTICLE = /^(?:the|my)\s+/i

export interface PlaceDraftInput {
  name: string
  /** As the user typed it: "SE1", "SW4 0AA", "sw40aa". */
  postcode: string
}

/** A place ready to store: label "Gym", alias "gym", the location from the postcode map. */
export interface NewPlaceSpec {
  label: string
  aliases: string[]
  /** The full postcode when one was given ("SW4 0AA"), else the outward code ("SE1"). */
  postcode: string
  area: string
  lat: number
  lon: number
  regionId: string
}

export type NewPlaceCheck =
  | { status: 'ok'; place: NewPlaceSpec }
  | { status: 'empty_name' }
  | { status: 'name_too_long' }
  | { status: 'duplicate'; name: string }
  | { status: 'unknown_postcode'; postcode: string; examples: string[] }

type NamedPlace = Pick<KnownPlace, 'label' | 'aliases'>

/** `ownPlaces`: the user's home, work and saved places (public ones may share a name). */
export function checkNewPlace(
  draft: PlaceDraftInput,
  ownPlaces: readonly NamedPlace[],
  postcodes: PostcodeMap,
): NewPlaceCheck {
  const name = cleanPlaceName(draft.name)
  if (name === '') return { status: 'empty_name' }
  if (name.length > MAX_PLACE_NAME_LENGTH) return { status: 'name_too_long' }
  if (isNameTaken(name, ownPlaces)) return { status: 'duplicate', name }
  return locatedPlace(name, draft.postcode, postcodes)
}

/** The line to show for a check that failed. */
export function describeNewPlaceProblem(check: Exclude<NewPlaceCheck, { status: 'ok' }>): string {
  switch (check.status) {
    case 'empty_name':
      return 'Give the place a name, e.g. "Gym".'
    case 'name_too_long':
      return `Keep the name to ${MAX_PLACE_NAME_LENGTH} characters or fewer.`
    case 'duplicate':
      return `You already have a place called "${check.name}". Pick another name.`
    case 'unknown_postcode':
      return `I don't know ${check.postcode} yet. I can save places at postcodes I know, e.g. ${check.examples.join(', ')}.`
  }
}

/** "  my Gym " → "Gym": trimmed, single spaces, no leading "the"/"my". */
export function cleanPlaceName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').replace(LEADING_ARTICLE, '')
}

function locatedPlace(name: string, typedPostcode: string, postcodes: PostcodeMap): NewPlaceCheck {
  const parsed = parsePostcode(typedPostcode)
  const location = parsed === null ? undefined : postcodes[parsed.outwardCode]
  if (parsed === null || location === undefined) {
    const shown = parsed?.postcode ?? typedPostcode.trim()
    return { status: 'unknown_postcode', postcode: shown, examples: postcodeExamples(postcodes) }
  }
  const place: NewPlaceSpec = {
    label: capitalised(name),
    aliases: [name.toLowerCase()],
    postcode: parsed.postcode,
    ...location,
  }
  return { status: 'ok', place }
}

function isNameTaken(name: string, ownPlaces: readonly NamedPlace[]): boolean {
  const wanted = comparable(name)
  return ownPlaces.some((place) =>
    [place.label, ...place.aliases].some((taken) => comparable(taken) === wanted),
  )
}

function postcodeExamples(postcodes: PostcodeMap): string[] {
  return Object.keys(postcodes).slice(0, POSTCODE_EXAMPLE_COUNT)
}

/** Case and punctuation don't make a different name: "St. Ives" = "st ives". */
function comparable(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
