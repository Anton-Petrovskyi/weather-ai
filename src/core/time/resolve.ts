// Resolves a free-text time reference ("tomorrow", "Saturday", "at 6") into a concrete window.
// Pure: "now" is passed in (from the injected Clock), never read from the system.
import type { DateTime } from 'luxon'

export interface TimeWindow {
  start: DateTime
  end: DateTime
}

export function resolveTimeRef(
  _timeRef: string | null,
  _now: DateTime,
  _zone = 'Europe/London',
): TimeWindow {
  throw new Error('Not implemented: resolveTimeRef')
}
