import { describe, expect, it } from 'vitest'
import { cleanFields, customWeatherProblem } from './custom-weather'

const RAIN = {
  from: '2027-06-15T16:00',
  to: '2027-06-15T20:00',
  set: { rainProb: 0.85, rainMm: 2.5 },
}

describe('customWeatherProblem', () => {
  it('accepts an event with numbers in bounds', () => {
    expect(customWeatherProblem(RAIN)).toBeNull()
  })

  it('accepts an event that only keeps the forecast (no fields set)', () => {
    expect(customWeatherProblem({ ...RAIN, set: {} })).toBeNull()
  })

  it('accepts quarter hours down to 15 minutes', () => {
    expect(
      customWeatherProblem({ ...RAIN, from: '2027-06-15T17:15', to: '2027-06-15T17:30' }),
    ).toBe(null)
  })

  it.each([
    [{ from: '2027-06-15T16:20' }, 'The start must be on a quarter hour'],
    [{ to: '2027-06-15T20:05' }, 'The end must be on a quarter hour'],
    [{ to: '2027-06-31T20:00' }, 'The end must be on a quarter hour'],
    [{ to: '2027-06-15T16:00' }, 'at least 15 minutes after the start'],
    [{ to: '2027-06-15T15:45' }, 'at least 15 minutes after the start'],
    [{ to: '2027-06-22T17:00' }, 'at most 7 days'],
  ])('refuses times %o', (change, message) => {
    expect(customWeatherProblem({ ...RAIN, ...change })).toContain(message)
  })

  it('allows exactly 7 days', () => {
    expect(customWeatherProblem({ ...RAIN, to: '2027-06-22T16:00' })).toBeNull()
  })

  it.each([
    [{ rainProb: 1.2 }, 'Rain chance must be 0–100%.'],
    [{ rainMm: 31 }, 'Rain must be 0–30 mm/h.'],
    [{ tempC: -16 }, 'Temperature must be −15 to 40°C.'],
    [{ tempC: 41 }, 'Temperature must be −15 to 40°C.'],
    [{ windMph: 81 }, 'Wind must be 0–80 mph.'],
    [{ gustMph: 101 }, 'Gusts must be 0–100 mph.'],
    [{ windMph: 30, gustMph: 25 }, 'Gusts must be at least the wind speed.'],
    [{ tempC: Number.NaN }, 'Temperature must be −15 to 40°C.'],
  ])('refuses fields %o', (set, message) => {
    expect(customWeatherProblem({ ...RAIN, set })).toBe(message)
  })

  it('accepts the bounds themselves', () => {
    const set = { rainProb: 1, rainMm: 30, tempC: -15, windMph: 80, gustMph: 100 }
    expect(customWeatherProblem({ ...RAIN, set })).toBeNull()
  })
})

describe('cleanFields', () => {
  it('keeps only known numeric fields', () => {
    const messy = { tempC: 6, isDaylight: true, rainMm: undefined } as never
    expect(cleanFields(messy)).toEqual({ tempC: 6 })
  })
})
