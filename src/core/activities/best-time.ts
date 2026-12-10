// Best-time finder: "when's best for my 2-hour soccer today?". Slides a window as long as the
// activity through the search span in 15-minute steps and judges each start like every scorer
// does (assessHours + the shared verdict rule) on the forecast hours it covers: the forecast is
// hourly, so 11:45–13:45 counts the 11:00 hour. The best start has the best verdict, then the
// lowest rain risk; ties go to the earliest, or to the one nearest the planned time when the
// user looks earlier or later. Also returns up to two other good slots and the wet spells
// around the best one, so the answer can say what it avoids. Pure.
import { HOUR_MS, isoFromMillis, toMillis } from '../time/local-time'
import type { TimeSpan } from '../time/types'
import type { Forecast, ForecastHour } from '../weather/types'
import { assessHours } from './assessment'
import { isRainyHour } from './rain'
import { scoreContext, scoreWindow } from './results'
import { hoursInWindow, runsOf } from './scoring-helpers'
import type { Thresholds } from './thresholds'
import type { ScoreResult, Verdict } from './types'

export const START_STEP_MIN = 15
export const MAX_ALTERNATIVES = 2
const MINUTE_MS = 60 * 1000

const VERDICT_RANK: Record<Verdict, number> = { good: 0, marginal: 1, bad: 2 }

export interface BestTimeInput {
  activityId: string
  forecast: Forecast
  /** Where a slot may start and must end. */
  span: TimeSpan
  durationMin: number
  thresholds: Thresholds
  /** Current time from the injected Clock, ISO 8601. */
  now: string
  /** The planned start: among equally good slots, the nearest wins. Null: the earliest wins. */
  nearTo: string | null
}

/** A run of rainy hours (by the activity's own limits) and its highest chance. */
export interface RainSpell {
  start: string
  end: string
  risk: number
}

export interface BestTime {
  /** False when no slot is good: `best` is then the least bad one. */
  hasGoodSlot: boolean
  /** The best slot, judged; its `window` is the slot itself. */
  best: ScoreResult
  /** Up to MAX_ALTERNATIVES other good slots, not overlapping the best or each other, by time. */
  alternatives: ScoreResult[]
  /** The last wet spell in the span that ends before the best slot. */
  rainBefore: RainSpell | null
  /** The first wet spell in the span that starts after it. */
  rainAfter: RainSpell | null
}

/** Null when no slot fits: the span is shorter than the activity, or has no forecast hours. */
export function findBestTime(input: BestTimeInput): BestTime | null {
  const ranked = rankSlots(judgeSlots(input), input)
  const [best] = ranked
  if (best === undefined) return null
  const hasGoodSlot = best.verdict === 'good'
  const wetSpells = rainSpellsIn(input)
  return {
    hasGoodSlot,
    best,
    alternatives: hasGoodSlot ? otherGoodSlots(ranked, best) : [],
    rainBefore: wetSpells.filter((spell) => endsBy(spell, best.window.start)).at(-1) ?? null,
    rainAfter: wetSpells.find((spell) => startsFrom(spell, best.window.end)) ?? null,
  }
}

/** Start times every START_STEP_MIN from the span's first quarter hour, while the slot fits. */
export function slotStarts(span: TimeSpan, durationMin: number): string[] {
  const stepMs = START_STEP_MIN * MINUTE_MS
  const firstStart = Math.ceil(toMillis(span.start) / stepMs) * stepMs
  const lastStart = toMillis(span.end) - durationMin * MINUTE_MS
  const starts: string[] = []
  for (let start = firstStart; start <= lastStart; start += stepMs) {
    starts.push(isoFromMillis(start))
  }
  return starts
}

function judgeSlots(input: BestTimeInput): ScoreResult[] {
  return slotStarts(input.span, input.durationMin)
    .map((start) => slotWindow(start, input.durationMin))
    .map((window) => judgeSlot(input, window))
    .filter((slot) => slot !== null)
}

function slotWindow(start: string, durationMin: number): TimeSpan {
  return { start, end: isoFromMillis(toMillis(start) + durationMin * MINUTE_MS) }
}

/** The shared verdict on the hours the slot covers; null when the forecast doesn't cover it. */
function judgeSlot(input: BestTimeInput, window: TimeSpan): ScoreResult | null {
  const hours = hoursInWindow(input.forecast.hours, window)
  if (!coversWindow(hours, window)) return null
  const assessment = assessHours(hours, input.thresholds, window)
  const result = scoreWindow(scoreContext(input, 'hourly'), assessment, input.thresholds)
  return { ...result, window }
}

function coversWindow(hours: readonly ForecastHour[], window: TimeSpan): boolean {
  const first = hours[0]
  const last = hours.at(-1)
  if (first === undefined || last === undefined) return false
  const coveredEnd = toMillis(last.time) + HOUR_MS
  return toMillis(first.time) <= toMillis(window.start) && coveredEnd >= toMillis(window.end)
}

/** Best first: verdict, then rain risk, then hard limits broken, then the tie-break. */
function rankSlots(slots: ScoreResult[], input: BestTimeInput): ScoreResult[] {
  const tieBreak = (slot: ScoreResult) => tieBreakDistance(slot, input)
  return [...slots].sort(
    (first, second) =>
      VERDICT_RANK[first.verdict] - VERDICT_RANK[second.verdict] ||
      first.risk - second.risk ||
      first.reasons.length - second.reasons.length ||
      tieBreak(first) - tieBreak(second),
  )
}

/** How far a slot starts from the planned time, or from the span's start (the earliest wins). */
function tieBreakDistance(slot: ScoreResult, input: BestTimeInput): number {
  const anchor = toMillis(input.nearTo ?? input.span.start)
  return Math.abs(toMillis(slot.window.start) - anchor)
}

function otherGoodSlots(ranked: readonly ScoreResult[], best: ScoreResult): ScoreResult[] {
  const chosen: ScoreResult[] = []
  for (const slot of ranked) {
    if (chosen.length === MAX_ALTERNATIVES || slot.verdict !== 'good') break
    const overlapsChosen = [best, ...chosen].some((other) => overlaps(slot.window, other.window))
    if (!overlapsChosen) chosen.push(slot)
  }
  return chosen.sort(
    (first, second) => toMillis(first.window.start) - toMillis(second.window.start),
  )
}

function overlaps(first: TimeSpan, second: TimeSpan): boolean {
  return (
    toMillis(first.start) < toMillis(second.end) && toMillis(second.start) < toMillis(first.end)
  )
}

function rainSpellsIn(input: BestTimeInput): RainSpell[] {
  const hours = hoursInWindow(input.forecast.hours, input.span)
  const wetRuns = runsOf(hours, (hour) => isRainyHour(hour, input.thresholds))
  return wetRuns.map((run) => ({
    start: run[0]?.time ?? input.span.start,
    end: isoFromMillis(toMillis(run.at(-1)?.time ?? input.span.start) + HOUR_MS),
    risk: Math.max(...run.map((hour) => hour.rainProb)),
  }))
}

function endsBy(spell: RainSpell, time: string): boolean {
  return toMillis(spell.end) <= toMillis(time)
}

function startsFrom(spell: RainSpell, time: string): boolean {
  return toMillis(spell.start) >= toMillis(time)
}
