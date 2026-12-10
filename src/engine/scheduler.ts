// With CLOCK=system the engine ticks on its own every TICK_STEP_MIN real minutes. With the
// simulated clock nothing ticks by itself: the demo panel drives ticks (runTicksBetween).
// The timer is unref'd so it never keeps the process alive.
import type { Clock } from '@/providers/clock/clock'
import { TICK_STEP_MIN } from './run-ticks'
import { tick } from './tick'
import type { TickDeps } from './types'

const SCHEDULER_INTERVAL_MS = TICK_STEP_MIN * 60 * 1000

/** Starts ticking; returns a function that stops it. */
export function startScheduler(deps: TickDeps, clock: Clock): () => void {
  const timer = setInterval(() => {
    tick(deps, clock.now()).catch((error: unknown) => {
      console.error('Engine tick failed:', error)
    })
  }, SCHEDULER_INTERVAL_MS)
  timer.unref()
  return () => clearInterval(timer)
}
