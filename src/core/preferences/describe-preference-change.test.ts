import { describe, expect, it } from 'vitest'
import { BUILT_IN_ACTIVITIES } from '../activities/built-ins'
import { mergeThresholds } from '../activities/thresholds'
import type { Preference } from '../intent/schema'
import { describePreferenceChange } from './describe-preference-change'
import { overridesForPreference } from './preference-overrides'

const CYCLING = BUILT_IN_ACTIVITIES.cycling.defaults

function describeSaving(preference: Preference): string {
  const after = mergeThresholds(CYCLING, overridesForPreference(preference, CYCLING))
  return describePreferenceChange(CYCLING, after, 'cycling')
}

describe('describePreferenceChange', () => {
  it('describes a new drizzle tolerance', () => {
    expect(describeSaving('drizzle_ok')).toBe("I'll ignore drizzle under 0.5 mm/h for cycling.")
  })

  it('joins two changes into one sentence', () => {
    expect(describeSaving('light_rain_ok')).toBe(
      "I'll ignore light rain under 1 mm/h and accept up to a 50% chance of rain for cycling.",
    )
  })

  it('describes a stricter rain setting', () => {
    expect(describeSaving('rain_averse')).toBe(
      "I'll count even drizzle from 0.05 mm/h and treat anything over a 15% chance of rain as a risk for cycling.",
    )
  })

  it('describes temperature and wind changes', () => {
    expect(describeSaving('cold_ok')).toBe("I'll be fine down to -3°C for cycling.")
    expect(describeSaving('wind_ok')).toBe("I'll accept wind up to 30 mph for cycling.")
  })

  it('says so when nothing changed', () => {
    expect(describePreferenceChange(CYCLING, CYCLING, 'cycling')).toBe(
      'Your cycling settings already cover that.',
    )
  })
})
