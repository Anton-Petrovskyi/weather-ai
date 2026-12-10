// Seeded fair-weather baseline: plausible, deterministic hourly values for a region. Every value
// is derived from a key like "42:london:2027-06-15:17:temp", so the same seed, region, date and
// hour always give the same weather. The baseline is flat fair weather (climate.ts): 22–24°C day
// and night, dry and calm; rain, wind and cold only come from events on top (scenarios, presets,
// the weather editor).
import type { DateTime } from 'luxon'
import { roundTo } from '@/core/lib/numbers'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import type { ForecastHour } from '@/core/weather/types'
import {
  DAY_TEMP_NOISE_C,
  FAIR_TEMP_C,
  GUST_FACTOR_RANGE,
  HOUR_TEMP_NOISE_C,
  MAX_BASELINE_RAIN_PROB,
  MIN_GUST_FACTOR,
  MIN_WIND_MPH,
  WIND_RANGE_MPH,
} from './climate'
import { isDaylightDuringHour } from './daylight'
import type { Region } from './regions'
import { signedNoise, unitRandom } from './seeded-random'

interface SeedKeys {
  day: string
  hour: string
}

function seedKeys(seed: number, region: Region, hourStart: DateTime): SeedKeys {
  const day = `${seed}:${region.id}:${localDateOf(hourStart)}`
  return { day, hour: `${day}:${hourStart.hour}` }
}

function baselineTempC(keys: SeedKeys): number {
  const dayNoise = signedNoise(unitRandom(`${keys.day}:temp`), DAY_TEMP_NOISE_C)
  const hourNoise = signedNoise(unitRandom(`${keys.hour}:temp`), HOUR_TEMP_NOISE_C)
  return roundTo(FAIR_TEMP_C + dayNoise + hourNoise, 1)
}

function baselineWindMph(keys: SeedKeys): number {
  return Math.round(MIN_WIND_MPH + unitRandom(`${keys.hour}:wind`) * WIND_RANGE_MPH)
}

function baselineGustMph(keys: SeedKeys, windMph: number): number {
  const gustFactor = MIN_GUST_FACTOR + unitRandom(`${keys.hour}:gust`) * GUST_FACTOR_RANGE
  return Math.round(windMph * gustFactor)
}

function baselineRainProb(keys: SeedKeys): number {
  return roundTo(unitRandom(`${keys.hour}:rain`) * MAX_BASELINE_RAIN_PROB, 2)
}

/** Baseline weather for the hour starting at `hourStart` (London time). */
export function baselineHour(seed: number, region: Region, hourStart: DateTime): ForecastHour {
  const keys = seedKeys(seed, region, hourStart)
  const windMph = baselineWindMph(keys)
  return {
    time: toIsoString(hourStart),
    tempC: baselineTempC(keys),
    rainProb: baselineRainProb(keys),
    rainMm: 0,
    windMph,
    gustMph: baselineGustMph(keys, windMph),
    isDaylight: isDaylightDuringHour(region, hourStart),
  }
}

/** Real hour starts in [from, to): DST days naturally get 23 or 25 of them. */
export function hourStartsBetween(from: DateTime, to: DateTime): DateTime[] {
  const starts: DateTime[] = []
  for (let hourStart = from; hourStart < to; hourStart = hourStart.plus({ hours: 1 })) {
    starts.push(hourStart)
  }
  return starts
}

export function baselineHours(
  seed: number,
  region: Region,
  from: DateTime,
  to: DateTime,
): ForecastHour[] {
  return hourStartsBetween(from, to).map((hourStart) => baselineHour(seed, region, hourStart))
}
