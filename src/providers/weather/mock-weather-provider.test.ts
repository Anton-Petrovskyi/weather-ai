import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import type { Forecast, ForecastDay, ForecastHour } from '@/core/weather/types'
import { ForecastSchema } from './forecast-schema'
import { MockWeatherProvider } from './mock-weather-provider'
import { loadScenario } from './scenario-loader'
import type { Scenario } from './scenario-schema'

const SEED = 42
const CLAPHAM = { lat: 51.4622, lon: -0.1381 }
const BRIGHTON_SEAFRONT = { lat: 50.8197, lon: -0.1366 }
const COMMUTE_RAIN = loadScenario('scenarios/commute-rain.json')
const FLIP_FLOP = loadScenario('scenarios/flip-flop.json')
const SUNNY_SATURDAY = loadScenario('scenarios/sunny-saturday-brighton.json')

function londonTime(local: string): DateTime {
  return DateTime.fromISO(local, { zone: 'Europe/London' })
}

interface ForecastAtOptions {
  place?: { lat: number; lon: number }
  scenarios?: Scenario[]
  seed?: number
}

function forecastAt(localAsOf: string, options: ForecastAtOptions = {}): Promise<Forecast> {
  const { place = CLAPHAM, scenarios = [], seed = SEED } = options
  const provider = new MockWeatherProvider({ seed, scenarios })
  return provider.getForecast({ ...place, asOf: londonTime(localAsOf) })
}

function hourAt(forecast: Forecast, localTime: string): ForecastHour {
  const wanted = londonTime(localTime).toMillis()
  const hour = forecast.hours.find(
    (candidate) => DateTime.fromISO(candidate.time).toMillis() === wanted,
  )
  if (hour === undefined) throw new Error(`No hour ${localTime} in the forecast`)
  return hour
}

function dayOn(forecast: Forecast, date: string): ForecastDay {
  const day = forecast.days.find((candidate) => candidate.date === date)
  if (day === undefined) throw new Error(`No day ${date} in the forecast`)
  return day
}

function hourGapsInMinutes(forecast: Forecast): number[] {
  const starts = forecast.hours.map((hour) => DateTime.fromISO(hour.time))
  return starts
    .slice(1)
    .map((start, index) => start.diff(starts[index] ?? start, 'minutes').minutes)
}

describe('MockWeatherProvider determinism', () => {
  it('returns the identical forecast for the same seed and asOf', async () => {
    expect(await forecastAt('2027-06-14T08:00')).toEqual(await forecastAt('2027-06-14T08:00'))
  })

  it('returns a different forecast for a different seed', async () => {
    const other = await forecastAt('2027-06-14T08:00', { seed: SEED + 1 })
    expect(other).not.toEqual(await forecastAt('2027-06-14T08:00'))
  })
})

describe('MockWeatherProvider forecast shape', () => {
  it('returns 48 consecutive hours and 7 days that pass ForecastSchema', async () => {
    const forecast = await forecastAt('2027-06-14T08:00')
    expect(ForecastSchema.safeParse(forecast).success).toBe(true)
    expect(forecast.hours).toHaveLength(48)
    expect(hourGapsInMinutes(forecast).every((gap) => gap === 60)).toBe(true)
    expect(forecast.days.map((day) => day.date)).toEqual([
      '2027-06-14',
      '2027-06-15',
      '2027-06-16',
      '2027-06-17',
      '2027-06-18',
      '2027-06-19',
      '2027-06-20',
    ])
  })

  it('starts at the hour containing asOf', async () => {
    const forecast = await forecastAt('2027-06-14T08:37')
    expect(forecast.hours[0]?.time).toBe('2027-06-14T08:00:00+01:00')
  })

  it('maps the request to the nearest region', async () => {
    expect((await forecastAt('2027-06-14T08:00')).regionId).toBe('london')
    expect((await forecastAt('2027-06-14T08:00', { place: BRIGHTON_SEAFRONT })).regionId).toBe(
      'brighton',
    )
  })

  it('stamps a scenario-free forecast as issued at asOf floored to the hour', async () => {
    expect((await forecastAt('2027-06-14T08:37')).issuedAt).toBe('2027-06-14T08:00:00+01:00')
  })
})

describe('MockWeatherProvider commute-rain scenario', () => {
  const scenarios = [COMMUTE_RAIN]

  it('shows a dry 18:00 in the 08:00 issue', async () => {
    const forecast = await forecastAt('2027-06-15T08:20', { scenarios })
    expect(hourAt(forecast, '2027-06-15T18:00').rainProb).toBe(0.1)
    expect(forecast.issuedAt).toBe('2027-06-15T08:00:00+01:00')
  })

  it('reissues hourly even when the scenario content has not changed', async () => {
    const forecast = await forecastAt('2027-06-15T14:10', { scenarios })
    expect(hourAt(forecast, '2027-06-15T18:00').rainProb).toBe(0.1)
    expect(forecast.issuedAt).toBe('2027-06-15T14:00:00+01:00')
  })

  it('shows rain at 18:00 in the 15:00 issue', async () => {
    const forecast = await forecastAt('2027-06-15T15:30', { scenarios })
    expect(hourAt(forecast, '2027-06-15T17:00').rainProb).toBe(0.65)
    expect(hourAt(forecast, '2027-06-15T18:00').rainProb).toBe(0.85)
    expect(forecast.issuedAt).toBe('2027-06-15T15:00:00+01:00')
  })

  it('leaves the baseline alone before the first issue', async () => {
    const withScenario = await forecastAt('2027-06-14T08:00', { scenarios })
    expect(withScenario).toEqual(await forecastAt('2027-06-14T08:00'))
  })

  it('does not affect Brighton', async () => {
    const options = { place: BRIGHTON_SEAFRONT }
    const withScenario = await forecastAt('2027-06-15T15:30', { ...options, scenarios })
    expect(withScenario).toEqual(await forecastAt('2027-06-15T15:30', options))
  })

  it('carries the evening rain into the daily point', async () => {
    const forecast = await forecastAt('2027-06-15T15:30', { scenarios })
    expect(dayOn(forecast, '2027-06-15').rainProb).toBe(0.85)
  })
})

describe('MockWeatherProvider sunny-saturday-brighton scenario', () => {
  const options = { place: BRIGHTON_SEAFRONT, scenarios: [SUNNY_SATURDAY] }

  it('makes Saturday calm, dry and warm in the daily forecast seen on Monday', async () => {
    const saturday = dayOn(await forecastAt('2027-06-14T08:00', options), '2027-06-19')
    expect(saturday).toMatchObject({ rainMm: 0, maxWindMph: 8, maxGustMph: 12, maxTempC: 24 })
    expect(saturday.rainProb).toBeLessThanOrEqual(0.1)
  })

  it('keeps every Saturday daytime hour calm, warmest from 11:00 to 18:00', async () => {
    const forecast = await forecastAt('2027-06-19T07:00', options)
    const daytime = forecast.hours.slice(0, 14)
    expect(daytime.every((hour) => hour.windMph === 8 && hour.rainMm === 0)).toBe(true)
    expect(hourAt(forecast, '2027-06-19T10:00').tempC).toBeLessThan(17)
    expect(hourAt(forecast, '2027-06-19T14:00').tempC).toBe(24)
    expect(hourAt(forecast, '2027-06-19T18:00').tempC).toBeLessThan(17)
  })

  it('turns Sunday showery', async () => {
    const sunday = dayOn(await forecastAt('2027-06-14T08:00', options), '2027-06-20')
    expect(sunday.rainProb).toBe(0.6)
  })
})

describe('MockWeatherProvider flip-flop scenario', () => {
  it.each([
    { asOf: '2027-06-16T15:29', issuedAt: '2027-06-16T15:00:00+01:00', rainy: false },
    { asOf: '2027-06-16T15:45', issuedAt: '2027-06-16T15:30:00+01:00', rainy: true },
    { asOf: '2027-06-16T16:15', issuedAt: '2027-06-16T16:00:00+01:00', rainy: false },
    { asOf: '2027-06-16T16:30', issuedAt: '2027-06-16T16:30:00+01:00', rainy: true },
    { asOf: '2027-06-16T16:50', issuedAt: '2027-06-16T16:45:00+01:00', rainy: false },
    { asOf: '2027-06-16T17:10', issuedAt: '2027-06-16T17:00:00+01:00', rainy: true },
  ])('at $asOf uses the issue of $issuedAt (rainy: $rainy)', async ({ asOf, issuedAt, rainy }) => {
    const forecast = await forecastAt(asOf, { scenarios: [FLIP_FLOP] })
    const evening = hourAt(forecast, '2027-06-16T17:00')
    expect(forecast.issuedAt).toBe(issuedAt)
    expect(evening.rainProb >= 0.6).toBe(rainy)
  })
})

describe('MockWeatherProvider across clock changes', () => {
  it('keeps 48 real hours across the spring-forward and skips local 01:00', async () => {
    const forecast = await forecastAt('2027-03-27T12:00')
    const times = forecast.hours.map((hour) => hour.time)
    expect(hourGapsInMinutes(forecast).every((gap) => gap === 60)).toBe(true)
    expect(times).toContain('2027-03-28T00:00:00+00:00')
    expect(times).toContain('2027-03-28T02:00:00+01:00')
    expect(times.some((time) => time.startsWith('2027-03-28T01:'))).toBe(false)
    expect(times.at(-1)).toBe('2027-03-29T12:00:00+01:00')
  })

  it('reports the spring-forward day with a summer-time sunrise', async () => {
    const forecast = await forecastAt('2027-03-27T12:00')
    expect(dayOn(forecast, '2027-03-28').sunrise.endsWith('+01:00')).toBe(true)
  })

  it('shows local 01:00 twice on the autumn change, once per offset', async () => {
    const forecast = await forecastAt('2027-10-30T12:00')
    const times = forecast.hours.map((hour) => hour.time)
    expect(hourGapsInMinutes(forecast).every((gap) => gap === 60)).toBe(true)
    expect(times).toContain('2027-10-31T01:00:00+01:00')
    expect(times).toContain('2027-10-31T01:00:00+00:00')
    expect(times.at(-1)).toBe('2027-11-01T10:00:00+00:00')
  })
})
