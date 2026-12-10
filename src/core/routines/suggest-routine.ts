// Deciding when to offer "Want me to keep an eye on it?" after an activity question, and what
// to prefill. A first question gets a soft offer (a footer under the answer); the same
// activity asked about on two different days at about the same time gets a strong one (the
// card open, "You've asked about cycling around 17:00 on Mon and Tue."). Never when a routine
// already covers it, while snoozed or after "Don't ask", or twice in a day for one activity.
// Pure and deterministic: the LLM plays no part in when the assistant offers.
import type { Weekday } from '../intent/schema'
import { toMillis } from '../time/local-time'
import {
  clockTimeOf,
  isWorkingDay,
  minutesApart,
  minutesOfDay,
  orderedDays,
  roundToQuarterHour,
  WORKING_DAYS,
} from './clock-time'

/** Two times within this many minutes are "about the same time". */
export const SAME_TIME_WINDOW_MIN = 60
/** Different calendar days the same question takes before the strong offer. */
export const STRONG_OFFER_MIN_DAYS = 2
/** "Not now" keeps the offer away this long. */
export const SNOOZE_DAYS = 7

/** One activity question as recorded: what, where from/to, and when it was about. */
export interface AskedQuestion {
  /** The activity id, or "other:<the user's words>" for an unsaved activity. */
  activityKey: string
  /** null when the place was unknown. */
  startPlaceId: string | null
  endPlaceId: string | null
  /** The local time it was about, "HH:mm" on a quarter hour. */
  targetTime: string
  weekday: Weekday
  /** The local date it was about, YYYY-MM-DD. */
  date: string
  /** The local date it was asked on, YYYY-MM-DD (the once-a-day guard counts these). */
  askedOn: string
  /** An offer was shown with its answer. */
  offered: boolean
}

/** An existing routine, as far as "does it already cover this?" goes. */
export interface CoveringRoutine {
  activityId: string
  days: readonly Weekday[]
  time: string
}

export interface SuggestionDismissal {
  activityKey: string
  kind: 'snooze' | 'never'
  /** A snooze's end, ISO 8601; null for "never". */
  until: string | null
}

export interface SuggestRoutineInput {
  question: AskedQuestion
  /** The user's earlier activity questions, any order. */
  earlier: readonly AskedQuestion[]
  routines: readonly CoveringRoutine[]
  dismissals: readonly SuggestionDismissal[]
  /** ISO 8601. */
  now: string
  /** Cycling, the umbrella, or a trip between home and work: a weekday one runs Mon–Fri. */
  commuteLike: boolean
  durationMin: number
}

export interface RoutineSuggestion {
  strength: 'soft' | 'strong'
  activityKey: string
  /** The weekdays the question(s) were about, Monday first. */
  askedDays: Weekday[]
  days: Weekday[]
  time: string
  durationMin: number
  startPlaceId: string | null
  endPlaceId: string | null
}

export function suggestRoutine(input: SuggestRoutineInput): RoutineSuggestion | null {
  const { question } = input
  if (isDismissed(input) || isCovered(question, input.routines)) return null
  if (wasOfferedToday(question, input.earlier)) return null
  const similar = input.earlier.filter((earlier) => isSimilar(earlier, question))
  const asked = [...similar, question]
  const askedDates = new Set(asked.map((entry) => entry.date))
  if (askedDates.size >= STRONG_OFFER_MIN_DAYS) return strongSuggestion(input, asked)
  return softSuggestion(input)
}

function softSuggestion({
  question,
  commuteLike,
  durationMin,
}: SuggestRoutineInput): RoutineSuggestion {
  const weekdayCommute = commuteLike && isWorkingDay(question.weekday)
  return {
    ...placesAndTime(question),
    strength: 'soft',
    askedDays: [question.weekday],
    days: weekdayCommute ? [...WORKING_DAYS] : [question.weekday],
    durationMin,
  }
}

/** The days asked, widened to Mon–Fri when they were all weekdays; the median time. */
function strongSuggestion(input: SuggestRoutineInput, asked: AskedQuestion[]): RoutineSuggestion {
  const askedDays = orderedDays(asked.map((entry) => entry.weekday))
  const allWorkingDays = askedDays.every(isWorkingDay)
  return {
    ...placesAndTime(input.question),
    strength: 'strong',
    askedDays,
    days: allWorkingDays ? [...WORKING_DAYS] : askedDays,
    time: medianTime(asked.map((entry) => entry.targetTime)),
    durationMin: input.durationMin,
  }
}

function placesAndTime(question: AskedQuestion) {
  return {
    activityKey: question.activityKey,
    time: question.targetTime,
    startPlaceId: question.startPlaceId,
    endPlaceId: question.endPlaceId,
  }
}

function isDismissed({ question, dismissals, now }: SuggestRoutineInput): boolean {
  return dismissals.some((dismissal) => {
    if (dismissal.activityKey !== question.activityKey) return false
    if (dismissal.kind === 'never' || dismissal.until === null) return true
    return toMillis(dismissal.until) > toMillis(now)
  })
}

/** A routine for this activity on that weekday at about that time (active or paused). */
function isCovered(question: AskedQuestion, routines: readonly CoveringRoutine[]): boolean {
  return routines.some(
    (routine) =>
      routine.activityId === question.activityKey &&
      routine.days.includes(question.weekday) &&
      minutesApart(routine.time, question.targetTime) <= SAME_TIME_WINDOW_MIN,
  )
}

/** At most one offer per activity per day asked: an ignored one is not repeated. */
function wasOfferedToday(question: AskedQuestion, earlier: readonly AskedQuestion[]): boolean {
  return earlier.some(
    (entry) =>
      entry.offered &&
      entry.activityKey === question.activityKey &&
      entry.askedOn === question.askedOn,
  )
}

/** Same activity, the same start place (or an unknown one), about the same time. */
function isSimilar(earlier: AskedQuestion, question: AskedQuestion): boolean {
  if (earlier.activityKey !== question.activityKey) return false
  const samePlace =
    earlier.startPlaceId === null ||
    question.startPlaceId === null ||
    earlier.startPlaceId === question.startPlaceId
  return samePlace && minutesApart(earlier.targetTime, question.targetTime) <= SAME_TIME_WINDOW_MIN
}

/** The middle time (the mean of the middle two for an even count), on a quarter hour. */
function medianTime(times: readonly string[]): string {
  const minutes = times.map(minutesOfDay).sort((first, second) => first - second)
  const middle = Math.floor(minutes.length / 2)
  const median =
    minutes.length % 2 === 1
      ? (minutes[middle] ?? 0)
      : ((minutes[middle - 1] ?? 0) + (minutes[middle] ?? 0)) / 2
  return clockTimeOf(roundToQuarterHour(median))
}
