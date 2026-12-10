import { describe, expect, it } from 'vitest'
import { mergeThresholds, type Thresholds } from './thresholds'

const DEFAULTS: Thresholds = {
  maxRainProb: 0.3,
  minRainMm: 0.2,
  minTempC: 2,
  maxWindMph: 20,
  needsDaylight: false,
}

describe('mergeThresholds', () => {
  it('lets a user override win over the default', () => {
    const merged = mergeThresholds(DEFAULTS, { minRainMm: 0.5, needsDaylight: true })
    expect(merged).toEqual({ ...DEFAULTS, minRainMm: 0.5, needsDaylight: true })
  })

  it('keeps the default when an override is undefined', () => {
    const merged = mergeThresholds(DEFAULTS, { maxRainProb: undefined, minTempC: 5 })
    expect(merged.maxRainProb).toBe(0.3)
    expect(merged.minTempC).toBe(5)
  })

  it('returns the defaults unchanged when there are no overrides', () => {
    expect(mergeThresholds(DEFAULTS, {})).toEqual(DEFAULTS)
  })

  it('clamps values to the same bounds as Intent customConditions', () => {
    const merged = mergeThresholds(DEFAULTS, {
      maxRainProb: 1.4,
      minTempC: -25,
      maxWindMph: 90,
      minRainMm: -1,
    })
    expect(merged).toMatchObject({ maxRainProb: 1, minTempC: -10, maxWindMph: 60, minRainMm: 0 })
  })

  it('clamps from below as well as above', () => {
    const merged = mergeThresholds(DEFAULTS, { maxRainProb: -0.2, minTempC: 40, maxWindMph: -5 })
    expect(merged).toMatchObject({ maxRainProb: 0, minTempC: 35, maxWindMph: 0 })
  })
})
