// Says in one sentence what a saved preference changed, e.g.
// "I'll ignore drizzle under 0.5 mm/h for cycling." Built from the before/after thresholds,
// so the text always matches what was actually stored.
import type { Thresholds } from '../activities/thresholds'

/** Rain tolerances up to this (mm/h) are "drizzle"; above it, "light rain". */
const DRIZZLE_MAX_MM = 0.5
const PERCENT = 100

export function describePreferenceChange(
  before: Thresholds,
  after: Thresholds,
  activityName: string,
): string {
  const changes = [
    rainAmountChange(before.minRainMm, after.minRainMm),
    rainChanceChange(before.maxRainProb, after.maxRainProb),
    temperatureChange(before.minTempC, after.minTempC),
    windChange(before.maxWindMph, after.maxWindMph),
  ].filter((change) => change !== null)
  if (changes.length === 0) return `Your ${activityName} settings already cover that.`
  return `I'll ${changes.join(' and ')} for ${activityName}.`
}

function rainAmountChange(before: number, after: number): string | null {
  if (after > before) {
    const kind = after <= DRIZZLE_MAX_MM ? 'drizzle' : 'light rain'
    return `ignore ${kind} under ${after} mm/h`
  }
  if (after < before) return `count even drizzle from ${after} mm/h`
  return null
}

function rainChanceChange(before: number, after: number): string | null {
  const percent = Math.round(after * PERCENT)
  if (after > before) return `accept up to a ${percent}% chance of rain`
  if (after < before) return `treat anything over a ${percent}% chance of rain as a risk`
  return null
}

function temperatureChange(before: number, after: number): string | null {
  if (after < before) return `be fine down to ${after}°C`
  if (after > before) return `want at least ${after}°C`
  return null
}

function windChange(before: number, after: number): string | null {
  if (after > before) return `accept wind up to ${after} mph`
  if (after < before) return `keep wind under ${after} mph`
  return null
}
