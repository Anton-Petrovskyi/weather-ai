// The chat answer for an activity check: one short sentence built from the scorer's verdict,
// reason codes, numbers and times, never by the LLM. Shape:
// "<lead> <when> in/at <place>: <details>[ — <advice>]."
// Hourly answers may cite clock times; daily ones say "looks/likely" and never cite hours.
import type { ReasonCode, ScoreResult, Verdict } from '../activities/types'
import { clockTime, roundedPercent } from './format'
import { placePhrase } from './place-phrase'

export interface ActivityAnswerInput {
  /** Fits "good for ___": "cycling", "the beach", "paddleboarding". Not used for the umbrella. */
  activityName: string
  placeLabel: string
  /** ResolvedTime.label: "tomorrow", "Saturday afternoon", "today at 18:00". */
  timeLabel: string
  score: ScoreResult
}

/** How far ahead the daily forecast reaches. */
export const FORECAST_DAYS = 7
const MAX_DETAILS = 2
const UMBRELLA = 'umbrella'

const UMBRELLA_LEADS: Record<Verdict, string> = {
  bad: 'Take an umbrella',
  marginal: 'Maybe pack a small umbrella',
  good: 'No umbrella needed',
}
const HOURLY_LEADS: Record<Verdict, string> = {
  good: 'Good for',
  marginal: 'Mixed for',
  bad: 'Not great for',
}
const DAILY_LEADS: Record<Verdict, string> = {
  good: 'Likely good for',
  marginal: 'Looks mixed for',
  bad: 'Looks poor for',
}

export function renderActivityAnswer(input: ActivityAnswerInput): string {
  if (input.score.horizon === 'beyond') return renderBeyondForecast(input.timeLabel)
  const when = `${whenPhrase(input.timeLabel)} ${placePhrase(input.placeLabel)}`
  const details = detailsFor(input.score).join(', ')
  const advice = adviceFor(input.score)
  const adviceClause = advice === null ? '' : ` — ${advice}`
  return `${leadFor(input)} ${when}: ${details}${adviceClause}.`
}

/** The honest reply for a time further ahead than the forecast reaches (no verdict). */
export function renderBeyondForecast(timeLabel: string): string {
  return `I can only see ${FORECAST_DAYS} days ahead, so I can't say for ${timeLabel} yet.`
}

function leadFor(input: ActivityAnswerInput): string {
  const { verdict, horizon, activityId } = input.score
  if (activityId === UMBRELLA) return UMBRELLA_LEADS[verdict]
  const leads = horizon === 'daily' ? DAILY_LEADS : HOURLY_LEADS
  return `${leads[verdict]} ${input.activityName}`
}

/** "on Saturday", "over the next 12 hours", "for the rest of this morning", "tomorrow at 08:00". */
function whenPhrase(timeLabel: string): string {
  if (timeLabel.startsWith('the next')) return `over ${timeLabel}`
  if (timeLabel.startsWith('the rest of')) return `for ${timeLabel}`
  if (/^(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(timeLabel)) return `on ${timeLabel}`
  return timeLabel
}

/** The most important reasons, plus the top temperature on a good day for an activity. */
function detailsFor(score: ScoreResult): string[] {
  const details = reasonDetails(score)
  const maxTempC = score.numbers.maxTempC
  const showWarmth = score.verdict === 'good' && score.activityId !== UMBRELLA
  if (showWarmth && maxTempC !== undefined) details.push(`up to ${Math.round(maxTempC)}°C`)
  return details
}

/** The MAX_DETAILS most important reasons in words: "dry", "rain from 17:40, ~80% chance". */
export function reasonDetails(score: ScoreResult): string[] {
  const reasons = score.reasons.map((reason) => reasonPhrase(reason, score))
  return reasons.filter((phrase) => phrase !== null).slice(0, MAX_DETAILS)
}

function reasonPhrase(reason: ReasonCode, score: ScoreResult): string | null {
  const isDaily = score.horizon === 'daily'
  switch (reason) {
    case 'dry':
      return isDaily ? 'looks dry' : 'dry'
    case 'drizzle_only':
      return isDaily ? 'only a little drizzle likely' : 'only a little drizzle'
    case 'rain_likely':
    case 'rain_possible':
      return rainPhrase(reason, score)
    case 'heavy_rain':
      return 'heavy at times'
    case 'too_windy':
      return withNumber(score.numbers.maxWindMph, (mph) => `wind up to ${mph} mph`)
    case 'too_gusty':
      return withNumber(score.numbers.maxGustMph, (mph) => `gusts up to ${mph} mph`)
    case 'too_cold':
      return withNumber(score.numbers.minTempC, (degrees) => `only ${degrees}°C`)
    case 'dark':
      return 'dark by then'
    case 'no_good_window':
      return 'no long enough good spell'
    case 'beyond_forecast':
      return null
  }
}

const RAIN_WORDS = {
  rain_likely: { from: 'rain from', plain: 'rain likely', daily: 'rain looks likely' },
  rain_possible: {
    from: 'some rain possible from',
    plain: 'some rain possible',
    daily: 'rain is possible',
  },
} as const

/** "rain from 17:40, ~80% chance"; daily: "rain looks likely, ~70% chance". */
function rainPhrase(reason: keyof typeof RAIN_WORDS, score: ScoreResult): string {
  const words = RAIN_WORDS[reason]
  const chance = `~${roundedPercent(score.numbers.rainRisk ?? score.risk)}% chance`
  const startsAt = score.times.rainStartsAt
  if (score.horizon === 'daily') return `${words.daily}, ${chance}`
  if (startsAt === undefined) return `${words.plain}, ${chance}`
  return `${words.from} ${clockTime(startsAt)}, ${chance}`
}

function withNumber(value: number | undefined, phrase: (rounded: number) => string): string | null {
  return value === undefined ? null : phrase(Math.round(value))
}

/** Activity-specific second clause: the beach's best window, a jacket for the ride. */
function adviceFor(score: ScoreResult): string | null {
  if (score.activityId === 'beach') return bestWindowAdvice(score)
  if (score.activityId === 'cycling') return rainGearAdvice(score)
  return null
}

function bestWindowAdvice(score: ScoreResult): string | null {
  if (score.bestWindow === undefined || score.verdict === 'bad') return null
  return `best from ${clockTime(score.bestWindow.start)} to ${clockTime(score.bestWindow.end)}`
}

function rainGearAdvice(score: ScoreResult): string | null {
  if (score.reasons.includes('rain_likely')) return 'take a jacket'
  if (score.reasons.includes('rain_possible')) return 'maybe pack a jacket'
  return null
}
