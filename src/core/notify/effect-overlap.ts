// Does a weather event touch a routine occurrence? Compared hour by hour, like the weather model:
// an overlay sets every hour it overlaps, even partly, and a scorer reads every hour the ride
// overlaps, so a 14:45–15:00 shower still wets a 14:00–14:30 swim (both use the 14:00 hour).
import type { DateTime } from 'luxon'
import { rideWindow } from '../activities/route'
import { clockTime } from '../answer/format'
import { startOfHour, toZonedDateTime } from '../time/local-time'
import type { TimeSpan } from '../time/types'

export function isAffected(departAt: string, durationMin: number, event: TimeSpan): boolean {
  const ride = hourSpan(rideWindow(departAt, durationMin))
  const weather = hourSpan(event)
  return weather.start < ride.end && ride.start < weather.end
}

/** "not affected (event ends 16:00)", or "(event starts 18:00)" for a later event. */
export function notAffectedReason(departAt: string, event: TimeSpan): string {
  if (toZonedDateTime(event.end) <= toZonedDateTime(departAt)) {
    return `not affected (event ends ${clockTime(event.end)})`
  }
  return `not affected (event starts ${clockTime(event.start)})`
}

interface HourSpan {
  start: DateTime
  end: DateTime
}

/** The whole hours a span touches: its start's hour to the end of its last partial hour. */
function hourSpan(span: TimeSpan): HourSpan {
  const end = toZonedDateTime(span.end)
  const endHour = startOfHour(end)
  return {
    start: startOfHour(toZonedDateTime(span.start)),
    end: endHour < end ? endHour.plus({ hours: 1 }) : endHour,
  }
}
