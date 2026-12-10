// Merges two places' forecasts (both ends of a route) into one worst-case series: for each time
// slot, the worse value of every field. The merged series is then assessed like any single
// place, so totals count each hour once instead of once per end.
import { toMillis } from '../time/local-time'
import type { ForecastDay, ForecastHour } from '../weather/types'

/** The same hour at two places: wetter, colder, windier; daylight only if light at both. */
export function worseOfHours(first: ForecastHour, second: ForecastHour): ForecastHour {
  return {
    time: first.time,
    tempC: Math.min(first.tempC, second.tempC),
    rainProb: Math.max(first.rainProb, second.rainProb),
    rainMm: Math.max(first.rainMm, second.rainMm),
    windMph: Math.max(first.windMph, second.windMph),
    gustMph: Math.max(first.gustMph, second.gustMph),
    isDaylight: first.isDaylight && second.isDaylight,
  }
}

/** The same day at two places: wetter, colder, windier; the shorter daylight. */
export function worseOfDays(first: ForecastDay, second: ForecastDay): ForecastDay {
  return {
    date: first.date,
    minTempC: Math.min(first.minTempC, second.minTempC),
    maxTempC: Math.min(first.maxTempC, second.maxTempC),
    rainProb: Math.max(first.rainProb, second.rainProb),
    rainMm: Math.max(first.rainMm, second.rainMm),
    maxWindMph: Math.max(first.maxWindMph, second.maxWindMph),
    maxGustMph: Math.max(first.maxGustMph, second.maxGustMph),
    sunrise: laterIso(first.sunrise, second.sunrise),
    sunset: earlierIso(first.sunset, second.sunset),
  }
}

/** Pairs hours by time. A slot missing from `second` keeps `first`'s hour as it is. */
export function worstCaseHours(
  first: readonly ForecastHour[],
  second: readonly ForecastHour[],
): ForecastHour[] {
  const secondByTime = new Map(second.map((hour) => [toMillis(hour.time), hour]))
  return first.map((hour) => {
    const sameHour = secondByTime.get(toMillis(hour.time))
    return sameHour ? worseOfHours(hour, sameHour) : hour
  })
}

/** Pairs days by date. A date missing from `second` keeps `first`'s day as it is. */
export function worstCaseDays(
  first: readonly ForecastDay[],
  second: readonly ForecastDay[],
): ForecastDay[] {
  const secondByDate = new Map(second.map((day) => [day.date, day]))
  return first.map((day) => {
    const sameDay = secondByDate.get(day.date)
    return sameDay ? worseOfDays(day, sameDay) : day
  })
}

function laterIso(first: string, second: string): string {
  return toMillis(first) >= toMillis(second) ? first : second
}

function earlierIso(first: string, second: string): string {
  return toMillis(first) <= toMillis(second) ? first : second
}
