// Wall-clock times of day as "HH:mm" strings and minutes since midnight: the small arithmetic
// routines need (shift by an hour, round to a quarter hour, how far apart two times are).
import type { Weekday } from '../intent/schema'
import { WEEKDAYS } from '../intent/schema'

export const MINUTES_PER_DAY = 24 * 60
export const MINUTES_PER_HOUR = 60
export const QUARTER_HOUR_MIN = 15
export const WORKING_DAYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri']

/** "17:45" → 1065. */
export function minutesOfDay(clockTime: string): number {
  const [hours, minutes] = clockTime.split(':').map(Number)
  return (hours ?? 0) * MINUTES_PER_HOUR + (minutes ?? 0)
}

/** 1065 → "17:45". Callers keep `minutes` within one day. */
export function clockTimeOf(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  const rest = minutes % MINUTES_PER_HOUR
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/** To the nearest quarter hour, never past 23:45. */
export function roundToQuarterHour(minutes: number): number {
  const rounded = Math.round(minutes / QUARTER_HOUR_MIN) * QUARTER_HOUR_MIN
  return Math.min(rounded, MINUTES_PER_DAY - QUARTER_HOUR_MIN)
}

/** How far apart two times of day are, the short way round midnight: 23:30 and 00:15 → 45. */
export function minutesApart(first: string, second: string): number {
  const difference = Math.abs(minutesOfDay(first) - minutesOfDay(second))
  return Math.min(difference, MINUTES_PER_DAY - difference)
}

export function isWorkingDay(day: Weekday): boolean {
  return WORKING_DAYS.includes(day)
}

/** Days in Monday-first order, without repeats. */
export function orderedDays(days: readonly Weekday[]): Weekday[] {
  return WEEKDAYS.filter((day) => days.includes(day))
}
