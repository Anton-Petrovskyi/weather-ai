// Plain-text pieces of a row in the "Your routines" panel: when the routine runs, where it goes,
// when it next departs and what its alerts watch for. Pure: "now" is passed in as ISO 8601.
import { THRESHOLD_BOUNDS, type Thresholds } from '../activities/thresholds'
import { roundedPercent } from '../answer/format'
import { describeDays } from '../answer/reply-templates'
import type { PlaceKind } from '../places/types'
import { toIsoString, toZonedDateTime } from '../time/local-time'
import { routeLabel } from './routine-label'
import { nextOccurrences, parseWeeklyRule } from './routine-rule'

/** A weekly rule repeats within 7 days; the 8th day covers "today's time already passed". */
const NEXT_OCCURRENCE_SEARCH_DAYS = 8
const NEXT_OCCURRENCE_FORMAT = 'ccc d LLL HH:mm'
const DISPLAY_LOCALE = 'en-GB'
const PERCENT = 100
/** Home and work are named by role first; other places by their own label. */
const PLACE_ROLE_NAMES: Partial<Record<PlaceKind, string>> = { home: 'Home', work: 'Work' }

export interface NamedPlace {
  label: string
  kind: PlaceKind
}

/** "Mon–Fri 17:45", "Every day 08:15", "Mon, Wed 07:30". */
export function describeSchedule(rrule: string): string {
  const rule = parseWeeklyRule(rrule)
  return `${capitalised(describeDays(rule.days))} ${twoDigits(rule.hour)}:${twoDigits(rule.minute)}`
}

/** "35 min" */
export function describeDuration(durationMin: number): string {
  return `${durationMin} min`
}

/** "Work (Shoreditch) → Home (Clapham)"; just the start place for a routine with no end. */
export function describeRoute(start: NamedPlace, end: NamedPlace | null): string {
  return routeLabel(placeName(start), end === null ? null : placeName(end))
}

/** "Work (Shoreditch)" for home and work; any other place by its label alone. */
export function placeName(place: NamedPlace): string {
  const roleName = PLACE_ROLE_NAMES[place.kind]
  return roleName === undefined ? place.label : `${roleName} (${place.label})`
}

/** The first departure at or after `now`, ISO 8601; null for a rule with no days. */
export function nextOccurrence(rrule: string, now: string): string | null {
  const searchEnd = toZonedDateTime(now).plus({ days: NEXT_OCCURRENCE_SEARCH_DAYS })
  return nextOccurrences(rrule, now, toIsoString(searchEnd))[0] ?? null
}

/** "Next: Tue 15 Jun 17:45" */
export function describeNextOccurrence(departAt: string): string {
  const local = toZonedDateTime(departAt).setLocale(DISPLAY_LOCALE)
  return `Next: ${local.toFormat(NEXT_OCCURRENCE_FORMAT)}`
}

/**
 * "Counts as bad: rain chance over 30%, below 2°C, wind over 20 mph · Heads-up if rain is ≥ 60%
 * likely during the trip". Two different numbers, so they are spelled out: the first part is
 * what makes an hour bad for the activity, the second is how likely rain on the trip must be
 * before a heads-up is sent. Temperature and wind limits at the edge of their bounds never
 * block anything, so they are left out.
 */
export function describeAlertSettings(thresholds: Thresholds, warnAt: number): string {
  const badWeather = [
    `rain chance over ${Math.round(thresholds.maxRainProb * PERCENT)}%`,
    minTemperaturePart(thresholds.minTempC),
    maxWindPart(thresholds.maxWindMph),
    thresholds.needsDaylight ? 'after dark' : null,
  ].filter((part) => part !== null)
  const headsUp = `Heads-up if rain is ≥ ${roundedPercent(warnAt)}% likely during the trip`
  return `Counts as bad: ${badWeather.join(', ')} · ${headsUp}`
}

function minTemperaturePart(minTempC: number): string | null {
  if (minTempC <= THRESHOLD_BOUNDS.minTempC.min) return null
  return `below ${minTempC}°C`
}

function maxWindPart(maxWindMph: number): string | null {
  if (maxWindMph >= THRESHOLD_BOUNDS.maxWindMph.max) return null
  return `wind over ${maxWindMph} mph`
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}
