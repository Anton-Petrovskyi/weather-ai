// The simulated clock the server uses. data/sim-clock.json is the source of truth: now() reads
// it on every call and set/advance write it, so a CLI `demo:reset` and the demo panel move a
// running server's clock too. The file is tiny, so one read per call is fine for a POC.
import type { DateTime, Duration } from 'luxon'
import type { Clock } from './clock'
import { DEFAULT_SIM_CLOCK_PATH, readSimClock, writeSimClock } from './sim-clock-store'
import { DEMO_START } from './simulated-clock'

export class FileSimulatedClock implements Clock {
  private readonly path: string

  constructor(path = DEFAULT_SIM_CLOCK_PATH) {
    this.path = path
  }

  /** The stored time, or DEMO_START before anything has been written. */
  now(): DateTime {
    return readSimClock(this.path) ?? DEMO_START
  }

  set(dt: DateTime): void {
    writeSimClock(dt, this.path)
  }

  advance(by: Duration): DateTime {
    const next = this.now().plus(by)
    this.set(next)
    return next
  }
}
