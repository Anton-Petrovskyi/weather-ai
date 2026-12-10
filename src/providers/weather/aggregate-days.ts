// Builds the daily forecast points from hourly ones: each day aggregates the hours of its
// London calendar date (23 or 25 of them on DST change days).
import type { DateTime } from 'luxon'
import { maxOf, minOf, roundTo, sumOf } from '@/core/lib/numbers'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import type { ForecastDay, ForecastHour } from '@/core/weather/types'
import { type GeoPoint, sunTimes } from './daylight'

const RAIN_MM_DECIMALS = 1

function hoursOnDate(hours: readonly ForecastHour[], date: string): ForecastHour[] {
  return hours.filter((hour) => localDateOf(hour.time) === date)
}

/** One daily point. Rain probability is the wettest hour's: "any meaningful rain today". */
export function aggregateDay(
  hours: readonly ForecastHour[],
  point: GeoPoint,
  day: DateTime,
): ForecastDay {
  const date = localDateOf(day)
  const dayHours = hoursOnDate(hours, date)
  if (dayHours.length === 0) throw new Error(`No forecast hours for ${date}`)
  const { sunrise, sunset } = sunTimes(point, day)
  return {
    date,
    minTempC: minOf(dayHours, (hour) => hour.tempC),
    maxTempC: maxOf(dayHours, (hour) => hour.tempC),
    rainProb: maxOf(dayHours, (hour) => hour.rainProb),
    rainMm: roundTo(
      sumOf(dayHours, (hour) => hour.rainMm),
      RAIN_MM_DECIMALS,
    ),
    maxWindMph: maxOf(dayHours, (hour) => hour.windMph),
    maxGustMph: maxOf(dayHours, (hour) => hour.gustMph),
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
