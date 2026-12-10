// Weekly routine rules as RFC 5545 RRULE strings, e.g. "FREQ=WEEKLY;BYDAY=MO,TU;BYHOUR=17;BYMINUTE=45".
// The hour and minute are Europe/London wall-clock time (no DTSTART: the POC is London-only),
// so a 08:15 ride stays at 08:15 across the clock changes. We only write and read this small
// weekly subset, so a hand-rolled parser with Luxon is simpler and DST-safe.
import type { DateTime } from 'luxon'
import { WEEKDAYS, type Weekday } from '../intent/schema'
import {
  atLocalHour,
  startOfLocalDate,
  startOfLocalDay,
  toIsoString,
  toZonedDateTime,
} from '../time/local-time'

/** RFC 5545 day codes, in the same order as WEEKDAYS (Monday first, like Luxon's 1–7). */
const RRULE_DAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const

export interface WeeklyRule {
  days: Weekday[]
  hour: number
  minute: number
}

export function formatWeeklyRule(rule: WeeklyRule): string {
  const dayCodes = sortedDays(rule.days).map((day) => RRULE_DAY_CODES[WEEKDAYS.indexOf(day)])
  return `FREQ=WEEKLY;BYDAY=${dayCodes.join(',')};BYHOUR=${rule.hour};BYMINUTE=${rule.minute}`
}

/** Reads a rule written by formatWeeklyRule. Throws on anything else. */
export function parseWeeklyRule(rrule: string): WeeklyRule {
  const parts = new Map(rrule.split(';').map((part) => part.split('=') as [string, string]))
  if (parts.get('FREQ') !== 'WEEKLY') throw new Error(`Unsupported routine rule: '${rrule}'`)
  return {
    days: (parts.get('BYDAY') ?? '').split(',').map((code) => weekdayFromCode(code, rrule)),
    hour: ruleNumber(parts.get('BYHOUR'), rrule),
    minute: ruleNumber(parts.get('BYMINUTE') ?? '0', rrule),
  }
}

/** Every occurrence start in [from, to), ISO 8601 London time, oldest first. */
export function nextOccurrences(rrule: string, from: string, to: string): string[] {
  const rule = parseWeeklyRule(rrule)
  const start = toZonedDateTime(from)
  const end = toZonedDateTime(to)
  const occurrences: string[] = []
  for (let day = startOfLocalDay(start); day < end; day = day.plus({ days: 1 })) {
    const occurrence = atLocalHour(day, rule.hour, rule.minute)
    if (isRuleDay(day, rule) && occurrence >= start && occurrence < end) {
      occurrences.push(toIsoString(occurrence))
    }
  }
  return occurrences
}

/** The departure on a London date ("2027-06-15") at the rule's time, ISO 8601. */
export function departureOn(rrule: string, localDate: string): string {
  const rule = parseWeeklyRule(rrule)
  return toIsoString(atLocalHour(startOfLocalDate(localDate), rule.hour, rule.minute))
}

function sortedDays(days: readonly Weekday[]): Weekday[] {
  return WEEKDAYS.filter((day) => days.includes(day))
}

function isRuleDay(day: DateTime, rule: WeeklyRule): boolean {
  const weekday = WEEKDAYS[day.weekday - 1]
  return weekday !== undefined && rule.days.includes(weekday)
}

function weekdayFromCode(code: string, rrule: string): Weekday {
  const index = RRULE_DAY_CODES.indexOf(code as (typeof RRULE_DAY_CODES)[number])
  const weekday = WEEKDAYS[index]
  if (weekday === undefined) throw new Error(`Unknown day '${code}' in routine rule: '${rrule}'`)
  return weekday
}

function ruleNumber(text: string | undefined, rrule: string): number {
  const value = Number(text)
  if (text === undefined || !Number.isInteger(value)) {
    throw new Error(`Missing or bad time in routine rule: '${rrule}'`)
  }
  return value
}
