// What kind of weather a set of hour fields describes (☀️ Sunny … ⛈ Storm), how bad each kind
// is, and the short "key numbers" text. Works on an event's partial fields (missing = fair
// weather) and on full forecast hours alike. Pure and client-safe.
import type { CustomWeatherField, CustomWeatherFields } from './custom-weather'

export const WEATHER_KINDS = [
  'sunny',
  'cloudy',
  'showers',
  'rain',
  'storm',
  'wind',
  'cold',
  'heat',
] as const
export type WeatherKind = (typeof WEATHER_KINDS)[number]

interface WeatherKindInfo {
  icon: string
  label: string
  /** Higher is worse: the day header shows the worst kind of the day. */
  severity: number
  /** The numbers worth showing on a block of this kind. */
  keyFields: readonly CustomWeatherField[]
}

const RAIN_FIELDS = ['rainProb', 'rainMm'] as const
const FIELD_ORDER: readonly CustomWeatherField[] = [
  'rainProb',
  'rainMm',
  'tempC',
  'windMph',
  'gustMph',
]

export const WEATHER_KIND_INFO: Record<WeatherKind, WeatherKindInfo> = {
  sunny: { icon: '☀️', label: 'Sunny', severity: 0, keyFields: ['tempC'] },
  cloudy: { icon: '⛅', label: 'Cloudy', severity: 1, keyFields: [...RAIN_FIELDS, 'tempC'] },
  heat: { icon: '🌡', label: 'Heat', severity: 2, keyFields: ['tempC'] },
  cold: { icon: '🥶', label: 'Cold', severity: 3, keyFields: ['tempC'] },
  showers: { icon: '🌦', label: 'Showers', severity: 4, keyFields: RAIN_FIELDS },
  rain: { icon: '🌧', label: 'Rain', severity: 5, keyFields: RAIN_FIELDS },
  wind: { icon: '💨', label: 'Strong wind', severity: 6, keyFields: ['windMph', 'gustMph'] },
  storm: { icon: '⛈', label: 'Storm', severity: 7, keyFields: [...RAIN_FIELDS, 'gustMph'] },
}

/** Rain this likely, or this heavy, counts as rain rather than showers. */
const RAIN_MIN_PROB = 0.7
const RAIN_MIN_MM = 1.5
const SHOWERS_MIN_PROB = 0.4
const CLOUDY_MIN_PROB = 0.1
/** Rain plus gusts this strong is a storm; the gusts alone (or this much wind) are strong wind. */
const STRONG_GUST_MIN_MPH = 40
const STRONG_WIND_MIN_MPH = 25
const COLD_MAX_C = 8
const HEAT_MIN_C = 30

/** The kind of weather the fields describe; missing fields count as fair weather. */
export function classifyWeather(fields: CustomWeatherFields): WeatherKind {
  if (isRainy(fields) && isGusty(fields)) return 'storm'
  if (isGusty(fields) || (fields.windMph ?? 0) >= STRONG_WIND_MIN_MPH) return 'wind'
  if (isRainy(fields)) return 'rain'
  if ((fields.rainProb ?? 0) >= SHOWERS_MIN_PROB) return 'showers'
  if (fields.tempC !== undefined && fields.tempC <= COLD_MAX_C) return 'cold'
  if (fields.tempC !== undefined && fields.tempC >= HEAT_MIN_C) return 'heat'
  if ((fields.rainProb ?? 0) >= CLOUDY_MIN_PROB) return 'cloudy'
  return 'sunny'
}

function isRainy(fields: CustomWeatherFields): boolean {
  return (fields.rainProb ?? 0) >= RAIN_MIN_PROB || (fields.rainMm ?? 0) >= RAIN_MIN_MM
}

function isGusty(fields: CustomWeatherFields): boolean {
  return (fields.gustMph ?? 0) >= STRONG_GUST_MIN_MPH
}

/** The worst kind among some hours (sunny for none): the day header's icon. */
export function worstKind(hours: readonly CustomWeatherFields[]): WeatherKind {
  return hours
    .map(classifyWeather)
    .reduce<WeatherKind>(
      (worst, kind) =>
        WEATHER_KIND_INFO[kind].severity > WEATHER_KIND_INFO[worst].severity ? kind : worst,
      'sunny',
    )
}

/** "🌧 Rain" */
export function kindTitle(kind: WeatherKind): string {
  const { icon, label } = WEATHER_KIND_INFO[kind]
  return `${icon} ${label}`
}

/** "85% · 2.5 mm/h": the kind's key numbers that are set, else every number that is set. */
export function keyNumbers(fields: CustomWeatherFields): string {
  const keyFields = WEATHER_KIND_INFO[classifyWeather(fields)].keyFields
  const shown = keyFields.filter((field) => fields[field] !== undefined)
  const fieldsToShow = shown.length > 0 ? shown : FIELD_ORDER
  return fieldsToShow
    .filter((field) => fields[field] !== undefined)
    .map((field) => formatField(field, fields[field] ?? 0))
    .join(' · ')
}

/** One number as the editor shows it: "85%", "2.5 mm/h", "14°C", "wind 30 mph", "gusts 50 mph". */
export function formatField(field: CustomWeatherField, value: number): string {
  switch (field) {
    case 'rainProb':
      return `${Math.round(value * 100)}%`
    case 'rainMm':
      return `${value} mm/h`
    case 'tempC':
      return `${Math.round(value)}°C`
    case 'windMph':
      return `wind ${Math.round(value)} mph`
    case 'gustMph':
      return `gusts ${Math.round(value)} mph`
  }
}

/** "🌧 Rain · 85% · 2.5 mm/h" */
export function weatherSummary(fields: CustomWeatherFields): string {
  const numbers = keyNumbers(fields)
  const title = kindTitle(classifyWeather(fields))
  return numbers === '' ? title : `${title} · ${numbers}`
}
