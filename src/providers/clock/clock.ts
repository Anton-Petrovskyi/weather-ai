// The Clock abstraction. Everything that needs "now" receives a Clock (or a DateTime from one),
// so the demo can run on simulated time and core logic stays pure and testable.
import type { DateTime } from 'luxon'

export const CLOCK_ZONE = 'Europe/London'

export interface Clock {
  /** Current time in Europe/London. */
  now(): DateTime
}
