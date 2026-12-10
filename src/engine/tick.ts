// The proactive engine. On each clock tick it evaluates every active routine:
//   1. expand the routine's RRULE to occurrences inside the look-ahead window (from clock.now())
//   2. fetch the forecast for the occurrence's places/time (WeatherProvider, asOf = now)
//   3. score with the activity's scorer + merged thresholds (src/core/activities)
//   4. shouldNotify() applies the five rules (relevant, material, new, actionable, allowed)
//   5. insert a notification with its dedup_key (UNIQUE: a duplicate insert is a no-op)
//   6. deliver to the feed (NOTIFY=feed) and mark it delivered
import type { Db } from '@/db/client'
import type { Clock } from '@/providers/clock/clock'
import type { WeatherProvider } from '@/providers/weather/weather-provider'

export interface TickDeps {
  clock: Clock
  weather: WeatherProvider
  db: Db
  /** How far ahead to look for routine occurrences. */
  lookAheadHours?: number
}

export interface TickResult {
  evaluated: number
  sent: number
  skipped: number
}

export async function tick(_deps: TickDeps): Promise<TickResult> {
  throw new Error('Not implemented: tick')
}
