// Where a best time may fall on one day: from the start of the waking day (07:00), or daylight
// for a daylight activity, to 22:00, or the end of daylight; never before now, and never before
// the planned start when the user asked for "later". Daylight comes from the forecast's hours,
// the same flag the scorers judge "dark" by. Pure.
import { WAKING_DAY } from '../time/day-parts'
import {
  atLocalHour,
  HOUR_MS,
  isoFromMillis,
  localDateOf,
  startOfLocalDate,
  toIsoString,
  toMillis,
} from '../time/local-time'
import type { TimeSpan } from '../time/types'
import type { ForecastHour } from '../weather/types'

export interface SearchSpanInput {
  /** The local day to search, YYYY-MM-DD. */
  date: string
  /** Current time from the injected Clock, ISO 8601. */
  now: string
  /** "later": search from the planned start on. Null: from the start of the day. */
  notBefore: string | null
  hours: readonly ForecastHour[]
  needsDaylight: boolean
}

/** Null when nothing of the day is left. */
export function bestTimeSearchSpan(input: SearchSpanInput): TimeSpan | null {
  const day = startOfLocalDate(input.date)
  const dayStart = toIsoString(atLocalHour(day, WAKING_DAY.startHour))
  const dayEnd = toIsoString(atLocalHour(day, WAKING_DAY.endHour))
  const daylight = input.needsDaylight ? daylightOn(input.date, input.hours) : null
  const startCandidates = [dayStart, input.now, input.notBefore, daylight?.start]
  const endCandidates = [dayEnd, daylight?.end]
  const start = Math.max(...definedMillis(startCandidates))
  const end = Math.min(...definedMillis(endCandidates))
  if (start >= end) return null
  return { start: isoFromMillis(start), end: isoFromMillis(end) }
}

/** From the first daylight hour's start to the last one's end on that date; null if none. */
function daylightOn(date: string, hours: readonly ForecastHour[]): TimeSpan | null {
  const daylightHours = hours.filter((hour) => hour.isDaylight && localDateOf(hour.time) === date)
  const first = daylightHours[0]
  const last = daylightHours.at(-1)
  if (first === undefined || last === undefined) return null
  return { start: first.time, end: isoFromMillis(toMillis(last.time) + HOUR_MS) }
}

function definedMillis(times: ReadonlyArray<string | null | undefined>): number[] {
  return times.filter((time) => time !== null && time !== undefined).map(toMillis)
}
