// Real wall-clock time. The only place in the app allowed to read the system time.
import { DateTime } from 'luxon'
import { CLOCK_ZONE, type Clock } from './clock'

export class SystemClock implements Clock {
  now(): DateTime {
    return DateTime.now().setZone(CLOCK_ZONE)
  }
}
