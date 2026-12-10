// Plain-text pieces of a row in the "Your places" panel (kind, other names, postcode and
// forecast region, which routines use it), the postcode picker's option labels, and why a place
// can't be deleted. Pure: the postcode map and the routine names are passed in.
import { parsePostcode } from './postcode'
import type { PlaceKind, PostcodeMap } from './types'

const KIND_NAMES: Record<PlaceKind, string> = {
  home: 'Home',
  work: 'Work',
  saved: 'Saved',
  public: 'Public',
}

/** "home" and "work" in the chat mean these places, so they always stay. */
const UNDELETABLE_KINDS: readonly PlaceKind[] = ['home', 'work']

interface DeletablePlace {
  label: string
  kind: PlaceKind
}

/** "Home", "Work", "Saved", "Public". */
export function describePlaceKind(kind: PlaceKind): string {
  return KIND_NAMES[kind]
}

/** '"home", "my place"': the names besides the label itself; null when there are none. */
export function describeAliases(label: string, aliases: readonly string[]): string | null {
  const others = aliases.filter((alias) => alias.toLowerCase() !== label.toLowerCase())
  if (others.length === 0) return null
  return others.map((alias) => `"${alias}"`).join(', ')
}

/** "SE1 (Southwark) · London forecast"; just the region for a place with no postcode. */
export function describeLocation(
  postcode: string | null,
  regionName: string,
  postcodes: PostcodeMap,
): string {
  const region = `${regionName} forecast`
  if (postcode === null) return region
  const area = areaOf(postcode, postcodes)
  const where = area === null ? postcode : `${postcode} (${area})`
  return `${where} · ${region}`
}

/** "Used by: Ride home" or "Not used by any routine". */
export function describeUsage(routineNames: readonly string[]): string {
  if (routineNames.length === 0) return 'Not used by any routine'
  return `Used by: ${routineNames.join(', ')}`
}

/** "SE1 · Southwark": an option in the add-place postcode picker. */
export function postcodeOptionLabel(outwardCode: string, area: string): string {
  return `${outwardCode} · ${area}`
}

/**
 * Why the place can't be deleted, or null if it can. A routine that uses it blocks the delete
 * even while paused: the routine row still points at the place.
 */
export function placeDeletionRefusal(
  place: DeletablePlace,
  routineNames: readonly string[],
): string | null {
  if (UNDELETABLE_KINDS.includes(place.kind)) {
    return `${place.label} is your ${place.kind} place, so it can't be deleted.`
  }
  if (routineNames.length === 0) return null
  const quoted = routineNames.map((name) => `"${name}"`).join(', ')
  const those = routineNames.length === 1 ? 'that routine' : 'those routines'
  return `${place.label} is used by ${quoted}. Delete ${those} first.`
}

function areaOf(postcode: string, postcodes: PostcodeMap): string | null {
  const outwardCode = parsePostcode(postcode)?.outwardCode
  if (outwardCode === undefined) return null
  return postcodes[outwardCode]?.area ?? null
}
