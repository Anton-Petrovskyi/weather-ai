// In-memory simulated clock for tests: starts at a fixed time and only moves when told to
// (set/advance). The server uses FileSimulatedClock, which keeps the time in a file instead.
import { DateTime, type Duration } from 'luxon'
import { DEMO_START_DATE, DEMO_START_TIME } from '@/lib/demo-week'
import { CLOCK_ZONE, type Clock } from './clock'

/** Demo start: Monday 14 June 2027, 08:00 London time (summer, so the beach day is believable). */
export const DEMO_START: DateTime = DateTime.fromISO(`${DEMO_START_DATE}T${DEMO_START_TIME}`, {
  zone: CLOCK_ZONE,
})

export class SimulatedClock implements Clock {
  private current: DateTime

  constructor(start: DateTime = DEMO_START) {
    this.current = start.setZone(CLOCK_ZONE)
  }

  now(): DateTime {
    return this.current
  }

  set(dt: DateTime): void {
    this.current = dt.setZone(CLOCK_ZONE)
  }

  advance(by: Duration): DateTime {
    this.current = this.current.plus(by)
    return this.current
  }
}
