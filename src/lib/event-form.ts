// The weather editor form's number fields as typed text, and back: the rain chance is shown in %
// (stored 0–1), and an empty field means "keep the forecast's value" (not set). Range checks are
// customWeatherProblem's job; this only refuses text that is not a number.
import {
  CUSTOM_WEATHER_FIELDS,
  type CustomWeatherField,
  type CustomWeatherFields,
} from './custom-weather'

export type EventFormValues = Record<CustomWeatherField, string>

const PERCENT = 100

export const FIELD_INPUT_LABELS: Record<CustomWeatherField, string> = {
  rainProb: 'Rain chance (%)',
  rainMm: 'Rain (mm/h)',
  tempC: 'Temperature (°C)',
  windMph: 'Wind (mph)',
  gustMph: 'Gusts (mph)',
}

export function formValuesOf(set: CustomWeatherFields): EventFormValues {
  const values = {} as EventFormValues
  for (const field of CUSTOM_WEATHER_FIELDS) values[field] = fieldText(field, set[field])
  return values
}

function fieldText(field: CustomWeatherField, value: number | undefined): string {
  if (value === undefined) return ''
  return field === 'rainProb' ? String(Math.round(value * PERCENT)) : String(value)
}

export type ParsedForm = { fields: CustomWeatherFields } | { problem: string }

export function fieldsFromForm(values: EventFormValues): ParsedForm {
  const fields: CustomWeatherFields = {}
  for (const field of CUSTOM_WEATHER_FIELDS) {
    const text = values[field].trim()
    if (text === '') continue
    const value = Number(text)
    if (!Number.isFinite(value))
      return { problem: `${FIELD_INPUT_LABELS[field]} must be a number.` }
    fields[field] = field === 'rainProb' ? value / PERCENT : value
  }
  return { fields }
}
