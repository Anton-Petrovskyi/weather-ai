// End-to-end story of Sam's ride home (Shoreditch → Clapham, 17:45, 35 min) with the real
// modules: mock forecasts from the demo scenarios → scoreRoute → shouldNotify, ticking every
// 15 min and feeding each sent notification back into the history. No DB, no LLM.
// Phase 3 replaces this with the DB-backed engine tick integration test.
import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '@/core/activities/built-ins'
import { scoreRoute } from '@/core/activities/route'
import type { NotificationKind } from '@/core/notify/dedup-key'
import {
  DEFAULT_NOTIFY_PREFS,
  type LatestScore,
  type NotifyDecision,
  type NotifyHistory,
  type SentNotification,
  shouldNotify,
  type Watch,
} from '@/core/notify/should-notify'
import { parseLocalDateTime, toIsoString } from '@/core/time/local-time'
import type { Forecast } from '@/core/weather/types'
import { DEFAULT_WEATHER_SEED, loadAllScenarios } from '@/providers/weather'
import { generateMockForecast } from '@/providers/weather/mock-weather-provider'

const SCENARIOS = loadAllScenarios('scenarios')
const SHOREDITCH = { lat: 51.5265, lon: -0.0795 }
const CLAPHAM = { lat: 51.4622, lon: -0.1381 }

const USER_ID = 'user-sam'
const ROUTINE_ID = 'ride-home'
const RIDE_DEPARTS_AT = '17:45'
const RIDE_DURATION_MIN = 35

const FIRST_TICK = '14:00'
const LAST_TICK = '17:30'
const TICK_EVERY_MIN = 15

const MONDAY = '2027-06-14'
const TUESDAY_COMMUTE_RAIN = '2027-06-15'
const WEDNESDAY_FLIP_FLOP = '2027-06-16'

interface TickResult {
  /** Local "HH:mm" of the tick. */
  at: string
  decision: NotifyDecision
  /** The notification as stored in the history, when one was sent. */
  sent?: SentNotification
}

interface RideDay {
  ticks: TickResult[]
  sentKinds: NotificationKind[]
  sentDedupKeys: string[]
  sent: SentNotification[]
  /** One line per tick, printed when an assertion fails. */
  trace: string
}

function londonTime(date: string, clockTime: string): DateTime {
  return parseLocalDateTime(`${date}T${clockTime}`)
}

function tickTimes(): string[] {
  const times: string[] = []
  const last = DateTime.fromISO(LAST_TICK)
  for (
    let tick = DateTime.fromISO(FIRST_TICK);
    tick <= last;
    tick = tick.plus({ minutes: TICK_EVERY_MIN })
  ) {
    times.push(tick.toFormat('HH:mm'))
  }
  return times
}

function rideHome(date: string): Watch {
  return {
    userId: USER_ID,
    routineId: ROUTINE_ID,
    activityId: 'cycling',
    active: true,
    occurrenceStart: toIsoString(londonTime(date, RIDE_DEPARTS_AT)),
  }
}

function forecastFor(place: { lat: number; lon: number }, asOf: DateTime): Forecast {
  return generateMockForecast(DEFAULT_WEATHER_SEED, SCENARIOS, { ...place, asOf })
}

/** Forecasts both ends of the ride as issued at `now` and scores it. */
function assessRide(watch: Watch, now: DateTime): LatestScore {
  const startForecast = forecastFor(SHOREDITCH, now)
  const score = scoreRoute({
    activityId: watch.activityId,
    startForecast,
    endForecast: forecastFor(CLAPHAM, now),
    departAt: watch.occurrenceStart,
    durationMin: RIDE_DURATION_MIN,
    thresholds: BUILT_IN_ACTIVITIES.cycling.defaults,
    now: toIsoString(now),
  })
  // Both ends of the ride are in the London region, so they share one issue time.
  return { forecastIssuedAt: startForecast.issuedAt, score }
}

/** Sam has a single routine, so this occurrence's warnings are all of today's warnings. */
function historyFrom(sentSoFar: readonly SentNotification[]): NotifyHistory {
  const warningsSentToday = sentSoFar.filter((sent) => sent.kind === 'warn').length
  return { forOccurrence: sentSoFar, warningsSentToday }
}

/** One engine tick for the ride home: forecast, score, decide. */
function runTick(date: string, at: string, sentSoFar: readonly SentNotification[]): TickResult {
  const now = londonTime(date, at)
  const watch = rideHome(date)
  const latest = assessRide(watch, now)
  const history = historyFrom(sentSoFar)
  const decision = shouldNotify(watch, latest, history, DEFAULT_NOTIFY_PREFS, toIsoString(now))
  if (decision.action === 'skip') return { at, decision }
  const { risk, times } = latest.score
  const sent = {
    kind: decision.kind,
    createdAt: toIsoString(now),
    risk,
    rainStartsAt: times.rainStartsAt,
  }
  return { at, decision, sent }
}

function describeTick({ at, decision }: TickResult): string {
  if (decision.action === 'send') return `${at} send ${decision.kind} (${decision.reason})`
  return `${at} skip ${decision.failedRule}: ${decision.reason}`
}

/** Ticks through the afternoon, feeding every sent notification back into the history. */
function simulateRideDay(date: string): RideDay {
  const sent: SentNotification[] = []
  const ticks = tickTimes().map((at) => {
    const tick = runTick(date, at, sent)
    if (tick.sent) sent.push(tick.sent)
    return tick
  })
  const sendDecisions = ticks.flatMap(({ decision }) =>
    decision.action === 'send' ? [decision] : [],
  )
  return {
    ticks,
    sentKinds: sendDecisions.map((decision) => decision.kind),
    sentDedupKeys: sendDecisions.map((decision) => decision.dedupKey),
    sent,
    trace: ticks.map(describeTick).join('\n'),
  }
}

describe("Sam's ride home, end to end (mock weather → scoreRoute → shouldNotify)", () => {
  it('warns exactly once on Tuesday when the 15:00 forecast brings rain for the ride', () => {
    const day = simulateRideDay(TUESDAY_COMMUTE_RAIN)
    expect(day.sentKinds, day.trace).toEqual(['warn'])
    expect(day.sentDedupKeys).toEqual([`${USER_ID}:${ROUTINE_ID}:${TUESDAY_COMMUTE_RAIN}:warn`])
  })

  it('sends nothing new when the same tick runs twice', () => {
    const day = simulateRideDay(TUESDAY_COMMUTE_RAIN)
    const warnTick = day.ticks.find((tick) => tick.sent?.kind === 'warn')
    if (!warnTick) throw new Error(`No warning sent:\n${day.trace}`)
    const sameTickAgain = runTick(TUESDAY_COMMUTE_RAIN, warnTick.at, day.sent)
    expect(sameTickAgain.decision, describeTick(sameTickAgain)).toMatchObject({
      action: 'skip',
      failedRule: 'new',
    })
  })

  it('stays silent on a dry Monday', () => {
    const day = simulateRideDay(MONDAY)
    expect(day.sentKinds, day.trace).toEqual([])
  })

  it('handles the Wednesday flip-flop: warn → all-clear → one update → silence', () => {
    const day = simulateRideDay(WEDNESDAY_FLIP_FLOP)
    const sentAt = day.ticks.filter((tick) => tick.sent).map((tick) => tick.at)
    expect(day.sentKinds, day.trace).toEqual(['warn', 'all_clear', 'update'])
    expect(sentAt).toEqual(['15:45', '16:00', '16:30'])
  })
})
