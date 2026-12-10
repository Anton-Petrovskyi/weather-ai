// The time of day an activity question was about, as a routine would run it: a clock time
// rounded to the quarter hour ("at 5" → 17:00, "at 3:10" → 15:15), the start of a day part
// ("this morning" → 08:00, "afternoon" → 13:00, "evening" → 18:00), or 08:00 for a whole day.
import type { Weekday } from '../intent/schema'
import { WEEKDAYS } from '../intent/schema'
import { localDateOf, toZonedDateTime } from '../time/local-time'
import type { ResolvedTime } from '../time/resolve'
import { clockTimeOf, MINUTES_PER_HOUR, roundToQuarterHour } from './clock-time'

/** When a morning plan usually starts; also used for "tomorrow" with no time. */
const MORNING_TIME = '08:00'
const AFTERNOON_TIME = '13:00'
const EVENING_TIME = '18:00'
const NOON_HOUR = 12
const EVENING_HOUR = 18

export interface QuestionTime {
  targetTime: string
  weekday: Weekday
  /** YYYY-MM-DD. */
  date: string
}

export function questionTimeOf(time: ResolvedTime): QuestionTime {
  const start = toZonedDateTime(time.window.start)
  const weekday = WEEKDAYS[start.weekday - 1] ?? 'mon'
  return { targetTime: targetTimeOf(time), weekday, date: localDateOf(start) }
}

function targetTimeOf(time: ResolvedTime): string {
  const start = toZonedDateTime(time.window.start)
  if (time.granularity === 'hour') {
    return clockTimeOf(roundToQuarterHour(start.hour * MINUTES_PER_HOUR + start.minute))
  }
  if (time.granularity !== 'part_of_day') return MORNING_TIME
  if (start.hour < NOON_HOUR) return MORNING_TIME
  return start.hour < EVENING_HOUR ? AFTERNOON_TIME : EVENING_TIME
}
