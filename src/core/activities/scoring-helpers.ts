// Picks the forecast hours and days a scorer should look at for a window, and trims
// day-sized windows down to the hours that matter (waking hours, daylight).
import { WAKING_DAY } from '../time/day-parts'
import {
  HOUR_MS,
  isoFromMillis,
  localDateOf,
  localHourOf,
  startOfLocalDate,
  toIsoString,
  toMillis,
  toZonedDateTime,
} from '../time/local-time'
import type { TimeSpan } from '../time/types'
import type { ForecastDay, ForecastHour } from '../weather/types'

/** Windows longer than the longest part of day (afternoon, 12–18) count as "day-sized". */
export const LONGEST_PART_OF_DAY_HOURS = 6

/** Hours that overlap the window, in forecast order. */
export function hoursInWindow(hours: readonly ForecastHour[], window: TimeSpan): ForecastHour[] {
  const windowStart = toMillis(window.start)
  const windowEnd = toMillis(window.end)
  return hours.filter((hour) => {
    const hourStart = toMillis(hour.time)
    return hourStart < windowEnd && hourStart + HOUR_MS > windowStart
  })
}

/** Days whose local date falls inside the window. */
export function daysInWindow(days: readonly ForecastDay[], window: TimeSpan): ForecastDay[] {
  const firstDate = localDateOf(window.start)
  const lastDate = localDateOf(toIsoString(toZonedDateTime(window.end).minus(1)))
  return days.filter((day) => day.date >= firstDate && day.date <= lastDate)
}

export function isDaySizedWindow(window: TimeSpan): boolean {
  const hours = (toMillis(window.end) - toMillis(window.start)) / HOUR_MS
  return hours > LONGEST_PART_OF_DAY_HOURS
}

export function isWakingHour(hour: ForecastHour): boolean {
  const localHour = localHourOf(hour.time)
  return localHour >= WAKING_DAY.startHour && localHour < WAKING_DAY.endHour
}

/** Keeps the matching hours; if none match, keeps them all so there is still something to judge. */
export function keepHoursOrAll(
  hours: readonly ForecastHour[],
  shouldKeep: (hour: ForecastHour) => boolean,
): ForecastHour[] {
  const kept = hours.filter(shouldKeep)
  return kept.length > 0 ? kept : [...hours]
}

/**
 * Runs of consecutive hours that pass `isInRun`, in forecast order: the good spells for the best
 * window, the wet spells around a best time.
 */
export function runsOf(
  hours: readonly ForecastHour[],
  isInRun: (hour: ForecastHour) => boolean,
): ForecastHour[][] {
  const runs: ForecastHour[][] = []
  let currentRun: ForecastHour[] = []
  for (const hour of hours) {
    if (isInRun(hour)) {
      currentRun = [...currentRun, hour]
      continue
    }
    if (currentRun.length > 0) runs.push(currentRun)
    currentRun = []
  }
  if (currentRun.length > 0) runs.push(currentRun)
  return runs
}

/** From the first hour's start to the last hour's end. Expects at least one hour. */
export function spanOfHours(hours: readonly ForecastHour[]): TimeSpan {
  const startMillis = Math.min(...hours.map((hour) => toMillis(hour.time)))
  const endMillis = Math.max(...hours.map((hour) => toMillis(hour.time))) + HOUR_MS
  return { start: isoFromMillis(startMillis), end: isoFromMillis(endMillis) }
}

/** From the first day's local midnight to the midnight after the last day. */
export function spanOfDays(days: readonly ForecastDay[]): TimeSpan {
  const dates = days.map((day) => day.date).sort()
  const firstDay = startOfLocalDate(dates[0] ?? '')
  const lastDay = startOfLocalDate(dates[dates.length - 1] ?? '')
  return { start: toIsoString(firstDay), end: toIsoString(lastDay.plus({ days: 1 })) }
}
