import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '../activities/built-ins'
import type { Thresholds } from '../activities/thresholds'
import { overridesForPreference } from './preference-overrides'

/** maxRainProb 0.3, minRainMm 0.2, minTempC 2, maxWindMph 20. */
const CYCLING = BUILT_IN_ACTIVITIES.cycling.defaults

function cyclingWith(set: Partial<Thresholds>): Thresholds {
  return { ...CYCLING, ...set }
}

describe('overridesForPreference', () => {
  it('ignores drizzle under 0.5 mm/h for drizzle_ok', () => {
    expect(overridesForPreference('drizzle_ok', CYCLING)).toEqual({ minRainMm: 0.5 })
  })

  it('never lowers an existing, larger rain tolerance for drizzle_ok', () => {
    const tolerant = cyclingWith({ minRainMm: 1.0 })
    expect(overridesForPreference('drizzle_ok', tolerant)).toEqual({ minRainMm: 1.0 })
  })

  it('accepts more chance of rain and up to 1 mm/h for light_rain_ok', () => {
    expect(overridesForPreference('light_rain_ok', CYCLING)).toEqual({
      maxRainProb: 0.5,
      minRainMm: 1.0,
    })
  })

  it('counts the lightest drizzle and accepts less chance of rain for rain_averse', () => {
    expect(overridesForPreference('rain_averse', CYCLING)).toEqual({
      maxRainProb: 0.15,
      minRainMm: 0.05,
    })
  })

  it('lowers the minimum temperature by 5 degrees for cold_ok', () => {
    expect(overridesForPreference('cold_ok', CYCLING)).toEqual({ minTempC: -3 })
  })

  it('raises the wind limit by 10 mph for wind_ok', () => {
    expect(overridesForPreference('wind_ok', CYCLING)).toEqual({ maxWindMph: 30 })
  })

  it('keeps every result within the shared bounds', () => {
    expect(
      overridesForPreference('light_rain_ok', cyclingWith({ maxRainProb: 0.9 })),
    ).toMatchObject({ maxRainProb: 1 })
    expect(overridesForPreference('rain_averse', cyclingWith({ maxRainProb: 0.1 }))).toMatchObject({
      maxRainProb: 0,
    })
    expect(overridesForPreference('cold_ok', cyclingWith({ minTempC: -8 }))).toEqual({
      minTempC: -10,
    })
    expect(overridesForPreference('wind_ok', cyclingWith({ maxWindMph: 55 }))).toEqual({
      maxWindMph: 60,
    })
  })
})
