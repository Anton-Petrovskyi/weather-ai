// Custom weather events drawn in the weather editor: their shape, the field bounds and the one
// validation that both the browser (before saving) and the server (before storing) run.
// Times are London wall-clock "YYYY-MM-DDTHH:mm" on quarter hours (the grid snaps to 15 min).
// No zod or luxon here, so the client bundle can use it; the stored-state schema wraps this
// check (providers/weather).
import { isCalendarDate, wallClockMinutesBetween } from './week-calendar'

export const CUSTOM_WEATHER_FIELDS = ['rainProb', 'rainMm', 'tempC', 'windMph', 'gustMph'] as const
export type CustomWeatherField = (typeof CUSTOM_WEATHER_FIELDS)[number]

/** The hour fields an event sets; a missing field keeps the forecast's value. */
export type CustomWeatherFields = Partial<Record<CustomWeatherField, number>>

export interface CustomWeatherEvent {
  id: string
  /** One of the mock regions: london, brighton, manchester, edinburgh. */
  regionId: string
  /** Local "YYYY-MM-DDTHH:mm" on a quarter hour, inclusive. */
  from: string
  /** Local "YYYY-MM-DDTHH:mm" on a quarter hour, exclusive. */
  to: string
  set: CustomWeatherFields
}

/** What the editor sends to save: no id creates a new event. */
export type CustomWeatherInput = Omit<CustomWeatherEvent, 'id'> & { id?: string }

interface FieldLimit {
  min: number
  max: number
  /** Shown when the value is out of bounds. */
  message: string
}

export const FIELD_LIMITS: Record<CustomWeatherField, FieldLimit> = {
  rainProb: { min: 0, max: 1, message: 'Rain chance must be 0–100%.' },
  rainMm: { min: 0, max: 30, message: 'Rain must be 0–30 mm/h.' },
  tempC: { min: -15, max: 40, message: 'Temperature must be −15 to 40°C.' },
  windMph: { min: 0, max: 80, message: 'Wind must be 0–80 mph.' },
  gustMph: { min: 0, max: 100, message: 'Gusts must be 0–100 mph.' },
}

export const MIN_EVENT_MINUTES = 15
export const MAX_EVENT_MINUTES = 7 * 24 * 60
export const MAX_CUSTOM_EVENTS = 50

const QUARTER_HOUR_PATTERN = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):(00|15|30|45)$/

/** The first thing wrong with an event, as one line for the editor; null when it is fine. */
export function customWeatherProblem(
  event: Pick<CustomWeatherEvent, 'from' | 'to' | 'set'>,
): string | null {
  return timeProblem(event.from, event.to) ?? fieldsProblem(event.set)
}

function timeProblem(from: string, to: string): string | null {
  if (!isQuarterHour(from)) return 'The start must be on a quarter hour (:00, :15, :30 or :45).'
  if (!isQuarterHour(to)) return 'The end must be on a quarter hour (:00, :15, :30 or :45).'
  const minutes = wallClockMinutesBetween(from, to)
  if (minutes < MIN_EVENT_MINUTES) return 'The end must be at least 15 minutes after the start.'
  if (minutes > MAX_EVENT_MINUTES) return 'An event can last at most 7 days.'
  return null
}

function isQuarterHour(localDateTime: string): boolean {
  const match = QUARTER_HOUR_PATTERN.exec(localDateTime)
  return match !== null && isCalendarDate(match[1] ?? '')
}

function fieldsProblem(set: CustomWeatherFields): string | null {
  for (const field of CUSTOM_WEATHER_FIELDS) {
    if (!isWithinLimit(field, set[field])) return FIELD_LIMITS[field].message
  }
  if (set.windMph !== undefined && set.gustMph !== undefined && set.gustMph < set.windMph) {
    return 'Gusts must be at least the wind speed.'
  }
  return null
}

function isWithinLimit(field: CustomWeatherField, value: number | undefined): boolean {
  if (value === undefined) return true
  const { min, max } = FIELD_LIMITS[field]
  return Number.isFinite(value) && value >= min && value <= max
}

/** Only the known fields that hold a number: drops stray keys and empty values. */
export function cleanFields(set: CustomWeatherFields): CustomWeatherFields {
  const cleaned: CustomWeatherFields = {}
  for (const field of CUSTOM_WEATHER_FIELDS) {
    const value = set[field]
    if (typeof value === 'number') cleaned[field] = value
  }
  return cleaned
}
