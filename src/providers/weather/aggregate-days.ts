// Builds the daily forecast points from hourly ones, like a Met Office day forecast: rain, wind
// and gusts summarise the daytime hours (07:00–21:00 local), so a breezy night on the coast does
// not spoil a calm, sunny day. Temperatures span the whole London calendar date (the overnight
// low is part of "today"); the daytime is the same 14 hours even on DST change days.
import type { DateTime } from 'luxon'
import { maxOf, minOf, roundTo, sumOf } from '@/core/lib/numbers'
import { localDateOf, localHourOf, toIsoString } from '@/core/time/local-time'
import type { ForecastDay, ForecastHour } from '@/core/weather/types'
import { type GeoPoint, sunTimes } from './daylight'

const RAIN_MM_DECIMALS = 1
/** First daytime hour (local), inclusive: the hour starting 07:00. */
export const DAYTIME_START_HOUR = 7
/** End of the daytime (local), exclusive: the last daytime hour starts at 20:00. */
export const DAYTIME_END_HOUR = 21

function hoursOnDate(hours: readonly ForecastHour[], date: string): ForecastHour[] {
  return hours.filter((hour) => localDateOf(hour.time) === date)
}

function isDaytimeHour(hour: ForecastHour): boolean {
  const localHour = localHourOf(hour.time)
  return localHour >= DAYTIME_START_HOUR && localHour < DAYTIME_END_HOUR
}

/** One daily point. Rain probability is the wettest daytime hour's: "any meaningful rain". */
export function aggregateDay(
  hours: readonly ForecastHour[],
  point: GeoPoint,
  day: DateTime,
): ForecastDay {
  const date = localDateOf(day)
  const dayHours = hoursOnDate(hours, date)
  const daytimeHours = dayHours.filter(isDaytimeHour)
  if (daytimeHours.length === 0) throw new Error(`No daytime forecast hours for ${date}`)
  const { sunrise, sunset } = sunTimes(point, day)
  return {
    date,
    minTempC: minOf(dayHours, (hour) => hour.tempC),
    maxTempC: maxOf(dayHours, (hour) => hour.tempC),
    rainProb: maxOf(daytimeHours, (hour) => hour.rainProb),
    rainMm: roundTo(
      sumOf(daytimeHours, (hour) => hour.rainMm),
      RAIN_MM_DECIMALS,
    ),
    maxWindMph: maxOf(daytimeHours, (hour) => hour.windMph),
    maxGustMph: maxOf(daytimeHours, (hour) => hour.gustMph),
    sunrise: toIsoString(sunrise),
    sunset: toIsoString(sunset),
  }
}

export function aggregateDays(
  hours: readonly ForecastHour[],
  point: GeoPoint,
  days: readonly DateTime[],
): ForecastDay[] {
  return days.map((day) => aggregateDay(hours, point, day))
}
