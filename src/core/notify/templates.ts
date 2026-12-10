// Notification text for proactive alerts (delivered into the chat thread). Code-generated from the score, never by the LLM:
// every number comes from score.numbers / score.times (chance rounded to 10%, times as HH:mm),
// so the wording is deterministic and testable.
import { BUILT_IN_ACTIVITY_IDS } from '../activities/built-ins'
import type { ScoreResult } from '../activities/types'
import { clockTime, roundedPercent } from '../answer/format'
import { toMillis } from '../time/local-time'
import type { NotificationKind } from './dedup-key'

export interface NotificationTemplateInput {
  kind: NotificationKind
  /** The routine's name, e.g. "Ride home". */
  routineName: string
  /** The routine's activity name, e.g. "Cycling commute", "Soccer": names a custom one's trip. */
  activityName: string
  /** The route in a sentence: "Shoreditch → Clapham", or "at Clapham Common" for one place. */
  route: string
  /** Departure, ISO 8601. */
  departAt: string
  score: ScoreResult
}

export interface RenderedNotification {
  title: string
  body: string
}

/** What a built-in activity's routine trip is called in a sentence: "your 17:45 ride". */
const TRIP_NOUNS: Readonly<Record<string, string>> = { cycling: 'ride' }
const DEFAULT_TRIP_NOUN = 'trip'
/** Custom activity names that read better as a short noun: "your 14:00 swim". */
const SHORT_NOUNS: Readonly<Record<string, string>> = {
  swimming: 'swim',
  running: 'run',
  walking: 'walk',
}
/** Advice that fits a journey (set off earlier); anything else is better moved. */
const JOURNEY_ADVICE = 'Leave earlier or pack a waterproof.'
const ACTIVITY_ADVICE = 'Consider moving it to a drier time.'
/** How a rain message opens: a first warning, or an update after an all-clear or a change. */
const RAIN_LEADS = { warn: 'Rain', update: 'Rain is back:' } as const

type RainKind = keyof typeof RAIN_LEADS

export function renderNotification(input: NotificationTemplateInput): RenderedNotification {
  const subject = titleSubject(input)
  switch (input.kind) {
    case 'warn':
      return { title: `Rain ${subject.preposition} ${subject.noun}`, body: rainBody('warn', input) }
    case 'update':
      return {
        title: `Rain is back ${subject.preposition} ${subject.noun}`,
        body: rainBody('update', input),
      }
    case 'all_clear':
      return {
        title: `All clear for ${subject.noun}`,
        body: `The rain has moved on — your ${tripPhrase(input)} looks dry.`,
      }
  }
}

/**
 * Built-in routines go by their name ("Rain on your ride home"); a custom activity's routine
 * is usually just named after the activity, so it goes by its trip noun ("Rain during your swim").
 */
function titleSubject(input: NotificationTemplateInput): { preposition: string; noun: string } {
  if (isBuiltIn(input.score.activityId)) {
    return { preposition: 'on', noun: `your ${lowercaseFirst(input.routineName)}` }
  }
  return {
    preposition: 'during',
    noun: `your ${tripNoun(input.score.activityId, input.activityName)}`,
  }
}

/** "Leave earlier…" for a cycling trip; "Consider moving it…" for an activity in one place. */
function adviceFor(activityId: string): string {
  return isJourney(activityId) ? JOURNEY_ADVICE : ACTIVITY_ADVICE
}

/** A trip you set off on (a ride), as opposed to an activity you go and do somewhere. */
export function isJourney(activityId: string): boolean {
  return TRIP_NOUNS[activityId] !== undefined
}

/**
 * "ride" for cycling, "trip" for the other built-ins; a custom activity goes by its own name
 * ("soccer"), shortened where one reads better ("swim").
 */
export function tripNoun(activityId: string, activityName: string): string {
  const builtInNoun = TRIP_NOUNS[activityId]
  if (builtInNoun !== undefined) return builtInNoun
  if (isBuiltIn(activityId)) return DEFAULT_TRIP_NOUN
  const name = activityName.toLowerCase()
  return SHORT_NOUNS[name] ?? name
}

/** "the ride" for a built-in; "your swim" for the user's own activity. */
export function tripReference(activityId: string, activityName: string): string {
  const owner = isBuiltIn(activityId) ? 'the' : 'your'
  return `${owner} ${tripNoun(activityId, activityName)}`
}

function isBuiltIn(activityId: string): boolean {
  return (BUILT_IN_ACTIVITY_IDS as readonly string[]).includes(activityId)
}

/**
 * When the rain starts, if that is after the departure; null when it is already falling (or
 * starts) as you set off, or the score has no start time: then the rain is "during" the trip.
 */
export function rainStartAfterDeparture(score: ScoreResult, departAt: string): string | null {
  const rainStartsAt = score.times.rainStartsAt
  if (rainStartsAt === undefined) return null
  return toMillis(rainStartsAt) > toMillis(departAt) ? rainStartsAt : null
}

/**
 * "Rain likely during your 17:45 ride Shoreditch → Clapham (~90%). Leave earlier or …" or, when
 * it starts later, "Rain from 18:15 (~70%) on your 17:45 ride Shoreditch → Clapham. Leave …".
 * A one-place routine reads "… during your 09:00 soccer at Clapham Common (~80%). Consider …".
 */
function rainBody(kind: RainKind, input: NotificationTemplateInput): string {
  const lead = RAIN_LEADS[kind]
  const chance = `(~${roundedPercent(rainRiskOf(input.score))}%)`
  const trip = `${tripPhrase(input)} ${input.route}`
  const advice = adviceFor(input.score.activityId)
  const startsAt = rainStartAfterDeparture(input.score, input.departAt)
  if (startsAt === null) return `${lead} likely during your ${trip} ${chance}. ${advice}`
  return `${lead} from ${clockTime(startsAt)} ${chance} on your ${trip}. ${advice}`
}

/** "17:45 ride", "09:00 soccer" */
function tripPhrase(input: NotificationTemplateInput): string {
  return `${clockTime(input.departAt)} ${tripNoun(input.score.activityId, input.activityName)}`
}

/** The chance of rain the scorer reported (rainRisk equals risk). */
function rainRiskOf(score: ScoreResult): number {
  return score.numbers.rainRisk ?? score.risk
}

function lowercaseFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}
