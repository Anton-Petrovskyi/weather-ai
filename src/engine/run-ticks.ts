// Time travel for the demo: moving the simulated clock from `from` to `to` runs one tick at
// every 15-minute boundary crossed in (from, to], exactly as a real scheduler ticking every
// 15 minutes would have, so skipping ahead never skips a warning.
import { DateTime } from 'luxon'
import { TICK_STEP_MIN } from '@/core/notify/alert-tick'
import { LONDON_ZONE, toIsoString } from '@/core/time/local-time'
import type { TickSummary } from '@/lib/proactive-types'
import { tick } from './tick'
import type { TickDeps, TickResult } from './types'

export { TICK_STEP_MIN }

const TICK_STEP_MS = TICK_STEP_MIN * 60 * 1000

/** Quarter-hour boundaries t with from < t <= to, oldest first. */
export function tickTimesBetween(from: DateTime, to: DateTime): DateTime[] {
  const times: DateTime[] = []
  const firstStep = Math.floor(from.toMillis() / TICK_STEP_MS) + 1
  for (let step = firstStep; step * TICK_STEP_MS <= to.toMillis(); step += 1) {
    times.push(DateTime.fromMillis(step * TICK_STEP_MS, { zone: LONDON_ZONE }))
  }
  return times
}

export async function runTicksBetween(
  deps: TickDeps,
  from: DateTime,
  to: DateTime,
): Promise<TickSummary> {
  const results: TickResult[] = []
  for (const at of tickTimesBetween(from, to)) results.push(await tick(deps, at))
  return summarise(results, toIsoString(to))
}

/** One or more ticks as the demo panel shows them; `fallbackAt` when no tick ran. */
export function summarise(results: readonly TickResult[], fallbackAt: string): TickSummary {
  return {
    at: results.at(-1)?.at ?? fallbackAt,
    ticks: results.length,
    sent: results.reduce((total, result) => total + result.sent, 0),
    decisions: results.flatMap((result) => result.decisions),
  }
}
