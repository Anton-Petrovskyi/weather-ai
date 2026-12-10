// The chat answer to "when's best?": the best slot the finder picked, what it avoids and other
// good slots, or the least bad slot when none is good. Built from the finder's numbers and
// times only (never by the LLM), like the other answer templates:
// "Best time for soccer today: 12:00–14:00 at Clapham Common, dry, 23°C, light wind. The rain
// (~90%) lasts until about 12:00. Also fine: 14:00–16:00 or 16:00–18:00."
import type { BestTime, RainSpell } from '../activities/best-time'
import type { ScoreResult } from '../activities/types'
import type { TimeSpan } from '../time/types'
import { reasonDetails } from './answer-templates'
import { clockTime, roundedPercent } from './format'

/** Up to this sustained wind (mph) reads as "light wind"; up to BREEZY_MAX_MPH as "breezy". */
const LIGHT_WIND_MAX_MPH = 12
const BREEZY_MAX_MPH = 20
const RAIN_REASONS = ['rain_likely', 'rain_possible', 'heavy_rain']

export interface BestTimeAnswerInput {
  /** Fits "Best time for ___": "soccer", "cycling", "the beach". */
  activityName: string
  /** Where, with its preposition: "at Clapham Common", "Shoreditch → Clapham". */
  where: string
  /** "today", "tomorrow", "Saturday". */
  dayLabel: string
  result: BestTime
}

export function renderBestTimeAnswer(input: BestTimeAnswerInput): string {
  const { result } = input
  if (!result.hasGoodSlot) return leastBadSentence(input)
  const sentences = [
    bestSlotSentence(input),
    rainBeforeSentence(result.rainBefore),
    rainAfterSentence(result.rainAfter),
    alternativesSentence(result.alternatives),
  ]
  return sentences.filter((sentence) => sentence !== null).join(' ')
}

/** Too little of the day is left (or forecast) for a slot as long as the activity. */
export function renderNoSlotLeft(activityName: string, dayLabel: string): string {
  return `There isn't a long enough slot left ${dayLabel} for ${activityName} — try another day.`
}

/** "Move my soccer to 12:00": a quick reply that becomes the routine change and its card. */
export function renderMoveRoutineReply(routineName: string, time: string): string {
  const name = routineName.charAt(0).toLowerCase() + routineName.slice(1)
  return `Move my ${name} to ${time}`
}

/** "12:00–14:00" */
export function slotTimes(window: TimeSpan): string {
  return `${clockTime(window.start)}–${clockTime(window.end)}`
}

function bestSlotSentence(input: BestTimeAnswerInput): string {
  const { best } = input.result
  const details = [...reasonDetails(best), temperaturePhrase(best), windPhrase(best)]
  const slot = `${slotTimes(best.window)} ${input.where}`
  return `Best time for ${input.activityName} ${input.dayLabel}: ${slot}, ${details.join(', ')}.`
}

/** "No dry slot for soccer today. The least bad: 15:00–17:00 at …, rain likely, ~60% chance." */
function leastBadSentence(input: BestTimeAnswerInput): string {
  const { best } = input.result
  const isRain = best.reasons.some((reason) => RAIN_REASONS.includes(reason))
  const lead = `No ${isRain ? 'dry' : 'good'} slot for ${input.activityName} ${input.dayLabel}.`
  const leastBad = `${slotTimes(best.window)} ${input.where}, ${reasonDetails(best).join(', ')}`
  return `${lead} The least bad: ${leastBad}.`
}

/** "23°C", or "18–23°C" when the slot warms up or cools down. */
function temperaturePhrase(slot: ScoreResult): string {
  const low = Math.round(slot.numbers.minTempC ?? 0)
  const high = Math.round(slot.numbers.maxTempC ?? 0)
  return low === high ? `${high}°C` : `${low}–${high}°C`
}

function windPhrase(slot: ScoreResult): string {
  const windMph = Math.round(slot.numbers.maxWindMph ?? 0)
  if (windMph <= LIGHT_WIND_MAX_MPH) return 'light wind'
  if (windMph <= BREEZY_MAX_MPH) return 'breezy'
  return `wind up to ${windMph} mph`
}

function rainBeforeSentence(spell: RainSpell | null): string | null {
  if (spell === null) return null
  return `The rain (~${roundedPercent(spell.risk)}%) lasts until about ${clockTime(spell.end)}.`
}

function rainAfterSentence(spell: RainSpell | null): string | null {
  if (spell === null) return null
  return `Rain from about ${clockTime(spell.start)} (~${roundedPercent(spell.risk)}%).`
}

function alternativesSentence(alternatives: readonly ScoreResult[]): string | null {
  if (alternatives.length === 0) return null
  return `Also fine: ${alternatives.map((slot) => slotTimes(slot.window)).join(' or ')}.`
}
