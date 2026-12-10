// Applying a change the user asked for in words ("1h earlier", "only on Tuesdays and Fridays",
// "no more on Fridays", "takes 1 hour now") to a routine's schedule, and the "17:00 → 16:00"
// text the confirm card shows. Pure: the chat stores the result only after the user confirms.
// A shift past midnight is refused, not wrapped: wrapping would also move the routine to the
// next day, a second change the user never asked for.
import { describeDays } from '../answer/reply-templates'
import type { RoutineChange, Weekday } from '../intent/schema'
import {
  clockTimeOf,
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
  minutesOfDay,
  orderedDays,
} from './clock-time'
import { formatWeeklyRule, parseWeeklyRule } from './routine-rule'

/** When a routine runs and for how long. */
export interface RoutineSchedule {
  days: Weekday[]
  /** Local departure, 24h "HH:mm". */
  time: string
  durationMin: number
}

export type RoutineChangeProblem = 'no_days_left' | 'crosses_midnight' | 'unchanged'

export type RoutineChangeResult =
  | { status: 'changed'; after: RoutineSchedule }
  | { status: 'invalid'; problem: RoutineChangeProblem }

export function scheduleOfRule(rrule: string, durationMin: number): RoutineSchedule {
  const rule = parseWeeklyRule(rrule)
  return {
    days: orderedDays(rule.days),
    time: clockTimeOf(rule.hour * MINUTES_PER_HOUR + rule.minute),
    durationMin,
  }
}

export function ruleOfSchedule(schedule: RoutineSchedule): string {
  const minutes = minutesOfDay(schedule.time)
  return formatWeeklyRule({
    days: schedule.days,
    hour: Math.floor(minutes / MINUTES_PER_HOUR),
    minute: minutes % MINUTES_PER_HOUR,
  })
}

/**
 * The update's fields on top of the current schedule. `days` replaces the days ("only on …"),
 * then `removeDays` takes some out; a new `time` wins over `shiftMinutes`.
 */
export function applyRoutineChange(
  current: RoutineSchedule,
  change: RoutineChange,
): RoutineChangeResult {
  const days = orderedDays(change.days ?? current.days).filter(
    (day) => !(change.removeDays ?? []).includes(day),
  )
  if (days.length === 0) return { status: 'invalid', problem: 'no_days_left' }
  const time = changedTime(current.time, change)
  if (time === null) return { status: 'invalid', problem: 'crosses_midnight' }
  const after = { days, time, durationMin: change.durationMin ?? current.durationMin }
  if (isSameSchedule(current, after)) return { status: 'invalid', problem: 'unchanged' }
  return { status: 'changed', after }
}

/**
 * What changes, before → after: "Mon–Fri 17:00 → 16:00", "Mon–Fri 17:00 → Tue, Fri 18:00",
 * "Mon–Fri → Mon–Thu 09:00", "120 → 60 min". Several changes are joined with ", ".
 */
export function describeRoutineChange(before: RoutineSchedule, after: RoutineSchedule): string {
  const parts = [schedulePart(before, after), durationPart(before, after)]
  return parts.filter((part) => part !== null).join(', ')
}

/** "Mon–Fri 17:00": the schedule as the routines panel shows it. */
export function describeWhen(schedule: Pick<RoutineSchedule, 'days' | 'time'>): string {
  return `${capitalisedDays(schedule.days)} ${schedule.time}`
}

function changedTime(currentTime: string, change: RoutineChange): string | null {
  if (change.time !== null) return change.time
  if (change.shiftMinutes === null) return currentTime
  const shifted = minutesOfDay(currentTime) + change.shiftMinutes
  if (shifted < 0 || shifted >= MINUTES_PER_DAY) return null
  return clockTimeOf(shifted)
}

function schedulePart(before: RoutineSchedule, after: RoutineSchedule): string | null {
  const daysChanged = capitalisedDays(before.days) !== capitalisedDays(after.days)
  const timeChanged = before.time !== after.time
  if (daysChanged && timeChanged) return `${describeWhen(before)} → ${describeWhen(after)}`
  if (daysChanged) return `${capitalisedDays(before.days)} → ${describeWhen(after)}`
  if (timeChanged) return `${describeWhen(before)} → ${after.time}`
  return null
}

function durationPart(before: RoutineSchedule, after: RoutineSchedule): string | null {
  if (before.durationMin === after.durationMin) return null
  return `${before.durationMin} → ${after.durationMin} min`
}

function isSameSchedule(first: RoutineSchedule, second: RoutineSchedule): boolean {
  return describeRoutineChange(first, second) === ''
}

function capitalisedDays(days: readonly Weekday[]): string {
  const text = describeDays(days)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
