// The user's warn level learns from "Not needed" feedback: every second "Not needed" for the
// same activity raises it by WARN_LEVEL_STEP, up to MAX_WARN_LEVEL, so a user who shrugs off
// light-rain warnings only hears about likelier rain. Never lowered automatically.
import { roundedPercent } from '../answer/format'
import { roundTo } from '../lib/numbers'

export const WARN_LEVEL_STEP = 0.1
export const MAX_WARN_LEVEL = 0.9
/** How many "Not needed" since the last raise it takes to raise the level again. */
export const NOT_NEEDED_PER_RAISE = 2
/** Warn levels are kept to one decimal (0.7, not 0.7999999). */
const WARN_LEVEL_DECIMALS = 1

export interface WarnLevelChange {
  warnAt: number
  changed: boolean
}

/** `notNeededSinceLastChange` includes the feedback being applied now. */
export function nextWarnLevel(current: number, notNeededSinceLastChange: number): WarnLevelChange {
  if (notNeededSinceLastChange < NOT_NEEDED_PER_RAISE) return { warnAt: current, changed: false }
  if (current >= MAX_WARN_LEVEL) return { warnAt: current, changed: false }
  const raised = Math.min(MAX_WARN_LEVEL, roundTo(current + WARN_LEVEL_STEP, WARN_LEVEL_DECIMALS))
  return { warnAt: raised, changed: true }
}

/** "Got it — I'll only warn you about cycling when rain is 70%+ likely." */
export function describeWarnLevelChange(activityName: string, warnAt: number): string {
  return `Got it — I'll only warn you about ${activityName} when rain is ${roundedPercent(warnAt)}%+ likely.`
}
