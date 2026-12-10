// Test builders for forecasts: a pleasant baseline (dry, mild, light wind, daylight 07–20)
// plus overrides for just the hours or days a test cares about. Times are London local
// ("2026-12-11T15:00"), so specs read like the situation they describe.
import type { DateTime } from 'luxon'
import { parseLocalDateTime, toIsoString } from '../time/local-time'
import type { TimeSpan } from '../time/types'
import type { Forecast, ForecastDay, ForecastHour } from '../weather/types'

const FORECAST_HOURS = 48
const FORECAST_DAYS = 7
const DAYLIGHT = { startHour: 7, endHour: 20 }

export const BASELINE_HOUR = {
  tempC: 20,
  rainProb: 0.05,
  rainMm: 0,
  windMph: 8,
  gustMph: 12,
} as const satisfies Partial<ForecastHour>

export const BASELINE_DAY = {
  minTempC: 12,
  maxTempC: 21,
  rainProb: 0.05,
  rainMm: 0,
  maxWindMph: 8,
  maxGustMph: 12,
} as const satisfies Partial<ForecastDay>

/** Applies `set` to every hour in [from, to) — local times. */
export interface HourOverride {
  from: string
  to: string
  set: Partial<ForecastHour>
}

export interface ForecastOptions {
  /** Local time of the first hourly point, e.g. "2026-12-10T10:00". */
  start: string
  hours?: HourOverride[]
  /** Overrides by local date, e.g. { '2026-12-13': { rainProb: 0.8 } }. */
  days?: Record<string, Partial<ForecastDay>>
}

/** A local time like "2026-12-11T15:00" as an ISO string with London's offset. */
export function londonIso(localTime: string): string {
  return toIsoString(fromLocal(localTime))
}

export function windowOf(startLocal: string, endLocal: string): TimeSpan {
  return { start: londonIso(startLocal), end: londonIso(endLocal) }
}

export function makeForecast(options: ForecastOptions): Forecast {
  const start = fromLocal(options.start)
  return {
    regionId: 'test-region',
    issuedAt: toIsoString(start),
    hours: buildHours(start, options.hours ?? []),
    days: buildDays(start, options.days ?? {}),
  }
}

function buildHours(start: DateTime, overrides: readonly HourOverride[]): ForecastHour[] {
  return Array.from({ length: FORECAST_HOURS }, (_, index) => {
    const time = start.plus({ hours: index })
    const baseline: ForecastHour = {
      ...BASELINE_HOUR,
      time: toIsoString(time),
      isDaylight: isDay(time),
    }
    return overrides.filter((override) => covers(override, time)).reduce(applyOverride, baseline)
  })
}

function buildDays(
  start: DateTime,
  overrides: Record<string, Partial<ForecastDay>>,
): ForecastDay[] {
  return Array.from({ length: FORECAST_DAYS }, (_, index) => {
    const day = start.startOf('day').plus({ days: index })
    const date = day.toFormat('yyyy-MM-dd')
    const sunrise = toIsoString(day.set({ hour: DAYLIGHT.startHour }))
    const sunset = toIsoString(day.set({ hour: DAYLIGHT.endHour }))
    return { ...BASELINE_DAY, date, sunrise, sunset, ...overrides[date] }
  })
}

function applyOverride(hour: ForecastHour, override: HourOverride): ForecastHour {
  return { ...hour, ...override.set }
}

function covers(override: HourOverride, time: DateTime): boolean {
  return time >= fromLocal(override.from) && time < fromLocal(override.to)
}

function isDay(time: DateTime): boolean {
  return time.hour >= DAYLIGHT.startHour && time.hour < DAYLIGHT.endHour
}

function fromLocal(localTime: string): DateTime {
  return parseLocalDateTime(localTime)
}
