// Step 3 of a weather question: fetch the forecast for the grounded place (as issued at the
// clock's "now") and run the activity's scorer with its thresholds (defaults merged with the
// user's overrides). Pure scorers from src/core make the call; this file only wires them up.
import { scoreBestWindow } from '@/core/activities/best-window'
import type { ScorerKind } from '@/core/activities/built-ins'
import { scoreGeneric } from '@/core/activities/generic'
import { scoreRoute } from '@/core/activities/route'
import { mergeThresholds, type Thresholds } from '@/core/activities/thresholds'
import type { ScoreInput, ScoreResult } from '@/core/activities/types'
import { scoreUmbrella } from '@/core/activities/umbrella'
import { buildHourlyStrip, type StripHour, tripStripWindow } from '@/core/answer/hourly-strip'
import type { KnownPlace } from '@/core/places/types'
import { DEFAULT_RIDE_MIN } from '@/core/routines/routine-from-draft'
import { localHourOf, toIsoString } from '@/core/time/local-time'
import type { TimeSpan } from '@/core/time/types'
import type { Forecast } from '@/core/weather/types'
import type { Conversation } from './conversation'
import type { ReadyGrounding } from './ground'
import type { ChatActivity, ChatDeps } from './types'

export interface Decision {
  score: ScoreResult
  strip: StripHour[]
}

/**
 * A ride with no place named ("can I cycle at 5?") is the morning commute to work before this
 * hour and the ride home from it on.
 */
const NOON_HOUR = 12

interface RideEnds {
  start: KnownPlace
  end: KnownPlace
}

const SINGLE_PLACE_SCORERS: Record<
  Exclude<ScorerKind, 'route'>,
  (input: ScoreInput) => ScoreResult
> = {
  umbrella: scoreUmbrella,
  best_window: scoreBestWindow,
  generic: scoreGeneric,
}

export async function decide(
  deps: ChatDeps,
  conversation: Conversation,
  grounding: ReadyGrounding,
): Promise<Decision> {
  const thresholds = thresholdsFor(grounding.activity, conversation)
  if (grounding.activity.scorer === 'route') {
    return decideRide(deps, conversation, grounding, thresholds)
  }
  const forecast = await forecastAt(deps, conversation, grounding.place)
  const window = grounding.time.window
  const score = SINGLE_PLACE_SCORERS[grounding.activity.scorer]({
    activityId: grounding.activity.id,
    forecast,
    window,
    thresholds,
    now: toIsoString(conversation.now),
  })
  const stripWindow = stripWindowFor(grounding, window, conversation)
  return { score, strip: buildHourlyStrip(forecast.hours, stripWindow, thresholds) }
}

/**
 * A ride leaves at the start of the asked-about window and takes DEFAULT_RIDE_MIN, or, for a
 * follow-up about a routine, goes its route and takes as long as it does.
 */
async function decideRide(
  deps: ChatDeps,
  conversation: Conversation,
  grounding: ReadyGrounding,
  thresholds: Thresholds,
): Promise<Decision> {
  const { start, end } = grounding.trip ?? rideEnds(grounding, conversation.context.places)
  const startForecast = await forecastAt(deps, conversation, start)
  const endForecast = await forecastAt(deps, conversation, end)
  const score = scoreRoute({
    activityId: grounding.activity.id,
    startForecast,
    endForecast,
    departAt: grounding.time.window.start,
    durationMin: grounding.trip?.durationMin ?? DEFAULT_RIDE_MIN,
    thresholds,
    now: toIsoString(conversation.now),
  })
  const stripWindow = stripWindowFor(grounding, score.window, conversation)
  return { score, strip: buildHourlyStrip(endForecast.hours, stripWindow, thresholds) }
}

/** A routine's trip shows the hours around it, so leaving earlier or later can be read off. */
function stripWindowFor(
  grounding: ReadyGrounding,
  scored: TimeSpan,
  conversation: Conversation,
): TimeSpan {
  if (grounding.trip === null) return scored
  return tripStripWindow(scored, toIsoString(conversation.now))
}

/**
 * "Cycle home" rides work → home and "cycle to work" home → work, when both are known. With no
 * place named, the time of day picks the direction; any other place is a ride around there.
 */
function rideEnds(grounding: ReadyGrounding, places: readonly KnownPlace[]): RideEnds {
  const destination = grounding.place
  const home = places.find((place) => place.kind === 'home')
  const work = places.find((place) => place.kind === 'work')
  if (home === undefined || work === undefined) return { start: destination, end: destination }
  const toWork = { start: home, end: work }
  const toHome = { start: work, end: home }
  if (!grounding.placeNamed) return isMorning(grounding.time.window.start) ? toWork : toHome
  if (destination.id === home.id) return toHome
  if (destination.id === work.id) return toWork
  return { start: destination, end: destination }
}

function isMorning(iso: string): boolean {
  return localHourOf(iso) < NOON_HOUR
}

export function thresholdsFor(activity: ChatActivity, conversation: Conversation): Thresholds {
  const overrides = conversation.context.overridesByActivity[activity.id] ?? {}
  return mergeThresholds(activity.defaults, overrides)
}

export function forecastAt(
  deps: ChatDeps,
  conversation: Conversation,
  place: KnownPlace,
): Promise<Forecast> {
  return deps.weather.getForecast({ lat: place.lat, lon: place.lon, asOf: conversation.now })
}
