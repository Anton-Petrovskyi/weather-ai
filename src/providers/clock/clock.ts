// The Clock abstraction. Everything that needs "now" receives a Clock (or a DateTime from one),
// so the demo can run on simulated time and core logic stays pure and testable.
import type { DateTime } from 'luxon'
import { LONDON_ZONE } from '@/core/time/local-time'

/** The clock always runs in London time: the POC is London-only. */
export const CLOCK_ZONE = LONDON_ZONE

export interface Clock {
  /** Current time in Europe/London. */
  now(): DateTime
}
