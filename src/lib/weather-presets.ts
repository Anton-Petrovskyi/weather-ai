// The preset chips of the weather editor's popover: each fills the event's fields in one click.
// A new event starts as Rain. Each preset is classified as its own kind (tested).
import type { CustomWeatherFields } from './custom-weather'
import type { WeatherKind } from './weather-kinds'

export interface WeatherPreset {
  kind: WeatherKind
  /** The chip text, after the kind's icon. */
  label: string
  set: CustomWeatherFields
}

export const WEATHER_PRESETS: readonly WeatherPreset[] = [
  { kind: 'sunny', label: 'Sunny & hot', set: { tempC: 28 } },
  { kind: 'cloudy', label: 'Cloudy', set: { rainProb: 0.15, tempC: 19 } },
  { kind: 'showers', label: 'Showers', set: { rainProb: 0.55, rainMm: 0.8 } },
  { kind: 'rain', label: 'Rain', set: { rainProb: 0.75, rainMm: 1.5 } },
  {
    kind: 'storm',
    label: 'Storm',
    set: { rainProb: 0.9, rainMm: 4, windMph: 25, gustMph: 50 },
  },
  { kind: 'wind', label: 'Strong wind', set: { windMph: 30, gustMph: 50 } },
  { kind: 'cold', label: 'Cold', set: { tempC: 6 } },
]

export const NEW_EVENT_PRESET_KIND: WeatherKind = 'rain'

/** The fields of a preset (a copy, so the form can change it). */
export function presetFields(kind: WeatherKind): CustomWeatherFields {
  const preset = WEATHER_PRESETS.find((candidate) => candidate.kind === kind)
  return { ...(preset?.set ?? {}) }
}
