// Seeded baseline weather: plausible, deterministic hourly values for a region. Every value is
// derived from a key like "42:london:2027-06-15:17:temp", so the same seed, region, date and hour
// always give the same weather. Rain stays light: real rain only comes from scenario overlays.
import type { DateTime } from 'luxon'
import { roundTo } from '@/core/lib/numbers'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import type { ForecastHour } from '@/core/weather/types'
import { BASELINE_RAIN_PROB_CAP, monthlyNormal, REGION_CLIMATES } from './climate'
import { isDaylightDuringHour } from './daylight'
import type { Region } from './regions'
import { signedNoise, unitRandom } from './seeded-random'

const COLDEST_HOUR = 5
const WARMEST_HOUR = 15
const HOURS_PER_DAY = 24
/** Day-to-day temperature swing around the monthly normal, ± °C. */
const DAY_TEMP_ANOMALY_C = 2
const HOUR_TEMP_NOISE_C = 0.4
/** Windiness of the whole day, as a multiple of the region's mean wind. */
const MIN_DAY_WIND_FACTOR = 0.7
const DAY_WIND_FACTOR_RANGE = 0.6
const HOUR_WIND_NOISE_MPH = 2
const MIN_GUST_FACTOR = 1.4
const GUST_FACTOR_RANGE = 0.3
/** Below this probability the hour is dry; above it, a drizzle of at most MAX_BASELINE_RAIN_MM. */
const DRIZZLE_MIN_PROB = 0.15
const MAX_BASELINE_RAIN_MM = 0.3

interface SeedKeys {
  day: string
  hour: string
}

function seedKeys(seed: number, region: Region, hourStart: DateTime): SeedKeys {
  const day = `${seed}:${region.id}:${localDateOf(hourStart)}`
  return { day, hour: `${day}:${hourStart.hour}` }
}

/** 0 at the coldest hour (05:00), 1 at the warmest (15:00), cosine-shaped in between. */
export function diurnalFraction(hour: number): number {
  if (hour >= COLDEST_HOUR && hour <= WARMEST_HOUR) {
    const progress = (hour - COLDEST_HOUR) / (WARMEST_HOUR - COLDEST_HOUR)
    return (1 - Math.cos(Math.PI * progress)) / 2
  }
  const hoursSinceWarmest = (hour - WARMEST_HOUR + HOURS_PER_DAY) % HOURS_PER_DAY
  const coolingHours = HOURS_PER_DAY - (WARMEST_HOUR - COLDEST_HOUR)
  return (1 + Math.cos((Math.PI * hoursSinceWarmest) / coolingHours)) / 2
}

function baselineTempC(keys: SeedKeys, region: Region, hourStart: DateTime): number {
  const normal = monthlyNormal(region.id, hourStart.month)
  const curve = normal.minC + diurnalFraction(hourStart.hour) * (normal.maxC - normal.minC)
  const dayAnomaly = signedNoise(unitRandom(`${keys.day}:temp`), DAY_TEMP_ANOMALY_C)
  const hourNoise = signedNoise(unitRandom(`${keys.hour}:temp`), HOUR_TEMP_NOISE_C)
  return roundTo(curve + dayAnomaly + hourNoise, 1)
}

function baselineWindMph(keys: SeedKeys, region: Region): number {
  const dayFactor = MIN_DAY_WIND_FACTOR + unitRandom(`${keys.day}:wind`) * DAY_WIND_FACTOR_RANGE
  const hourNoise = signedNoise(unitRandom(`${keys.hour}:wind`), HOUR_WIND_NOISE_MPH)
  return Math.max(0, Math.round(REGION_CLIMATES[region.id].meanWindMph * dayFactor + hourNoise))
}

function baselineGustMph(keys: SeedKeys, windMph: number): number {
  const gustFactor = MIN_GUST_FACTOR + unitRandom(`${keys.hour}:gust`) * GUST_FACTOR_RANGE
  return Math.round(windMph * gustFactor)
}

function baselineRainProb(keys: SeedKeys, region: Region): number {
  const ceiling = Math.min(REGION_CLIMATES[region.id].maxBaselineRainProb, BASELINE_RAIN_PROB_CAP)
  return roundTo(unitRandom(`${keys.hour}:rain`) * ceiling, 2)
}

function baselineRainMm(keys: SeedKeys, rainProb: number): number {
  if (rainProb < DRIZZLE_MIN_PROB) return 0
  return roundTo(unitRandom(`${keys.hour}:rainMm`) * MAX_BASELINE_RAIN_MM, 1)
}

/** Baseline weather for the hour starting at `hourStart` (London time). */
export function baselineHour(seed: number, region: Region, hourStart: DateTime): ForecastHour {
  const keys = seedKeys(seed, region, hourStart)
  const windMph = baselineWindMph(keys, region)
  const rainProb = baselineRainProb(keys, region)
  return {
    time: toIsoString(hourStart),
    tempC: baselineTempC(keys, region, hourStart),
    rainProb,
    rainMm: baselineRainMm(keys, rainProb),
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
