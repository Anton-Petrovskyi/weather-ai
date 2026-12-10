// The weather editor's scenario words: the day-header chips, the ghost blocks of an upcoming
// forecast version ("⏳ From 15:00: 🌧 Rain 85%"), the rows of a scenario's version timeline
// and the region tab badge. Short enough for a ~100 px block; the full text goes in titles.
// Pure, so it is tested without a browser.
import type { CustomWeatherFields } from '@/lib/custom-weather'
import type {
  ScenarioSummary,
  ScenarioVersionRow,
  UpcomingBlock,
  VersionStatus,
  WeekOverlay,
} from '@/lib/weather-editor-types'
import {
  classifyWeather,
  formatField,
  keyNumbers,
  WEATHER_KIND_INFO,
  worstKind,
} from '@/lib/weather-kinds'
import { clockPart, datePart, timeRange, weekdayClock } from './weather-editor-text'

const PERCENT = 100

/** "📋 commute-rain" */
export function scenarioChipLabel(scenario: Pick<ScenarioSummary, 'id'>): string {
  return `📋 ${scenario.id}`
}

/** The chip's tooltip: the scenario's description and what a click does. */
export function scenarioChipTitle(scenario: Pick<ScenarioSummary, 'description'>): string {
  return `${scenario.description}\nClick for its forecast versions.`
}

/** "15:00", or "Tue 08:00" when issued on another day than the hours it covers. */
function issueClock(issuedAt: string, coveredFrom: string): string {
  return datePart(issuedAt) === datePart(coveredFrom) ? clockPart(issuedAt) : weekdayClock(issuedAt)
}

/** "⏳ From 15:00" */
export function ghostWhen(block: Pick<UpcomingBlock, 'issuedAt' | 'from'>): string {
  return `⏳ From ${issueClock(block.issuedAt, block.from)}`
}

/** "🌧 Rain 85%": the type, then the rain chance (or the type's key numbers without one). */
export function ghostWeather(set: CustomWeatherFields): string {
  const { icon, label } = WEATHER_KIND_INFO[classifyWeather(set)]
  const numbers =
    set.rainProb === undefined ? keyNumbers(set) : formatField('rainProb', set.rainProb)
  return numbers === '' ? `${icon} ${label}` : `${icon} ${label} ${numbers}`
}

/** "⏳ From 15:00: 🌧 Rain 85%" */
export function ghostLabel(block: Pick<UpcomingBlock, 'issuedAt' | 'from' | 'set'>): string {
  return `${ghostWhen(block)}: ${ghostWeather(block.set)}`
}

/** The ghost's tooltip and aria label: what, when, from which scenario, and that it is not real yet. */
export function ghostTooltip(block: UpcomingBlock): string {
  return `${ghostLabel(block)} · ${timeRange(block.from, block.to)}. Upcoming forecast of ${block.scenarioId}, not in effect yet: click for its versions.`
}

/** "70%", "10–85%" across several overlays, or "" when none sets a rain chance. */
function rainRange(sets: readonly CustomWeatherFields[]): string {
  const chances = sets
    .map((set) => set.rainProb)
    .filter((chance) => chance !== undefined)
    .map((chance) => Math.round(chance * PERCENT))
  if (chances.length === 0) return ''
  const low = Math.min(...chances)
  const high = Math.max(...chances)
  return low === high ? `${high}%` : `${low}–${high}%`
}

/** The hours a version covers, from its earliest start to its latest end. */
function coveredRange(overlays: readonly WeekOverlay[]): { from: string; to: string } {
  const froms = overlays.map((overlay) => overlay.from).sort()
  const tos = overlays.map((overlay) => overlay.to).sort()
  return { from: froms[0] ?? '', to: tos.at(-1) ?? '' }
}

/** "15:30 🌧 70% · 17:00–19:00", "15:00 🌧 10–85% · 16:00–20:00" or "Always ☀️ 5% · …". */
export function versionRowText(row: ScenarioVersionRow): string {
  const covered = coveredRange(row.overlays)
  const when = row.issuedAt === null ? 'Always' : issueClock(row.issuedAt, covered.from)
  if (row.overlays.length === 0) return `${when} no change`
  const sets = row.overlays.map((overlay) => overlay.set)
  const weather = [WEATHER_KIND_INFO[worstKind(sets)].icon, rainRange(sets)]
    .filter((part) => part !== '')
    .join(' ')
  return `${when} ${weather} · ${timeRange(covered.from, covered.to)}`
}

const STATUS_MARKS: Record<VersionStatus, string> = {
  always: '',
  past: 'past',
  current: '← current',
  next: 'next',
  later: '',
}

/** "← current", "next", "past" or "". */
export function versionStatusMark(status: VersionStatus): string {
  return STATUS_MARKS[status]
}

/** The region tab badge's tooltip: "2 weather changes this week (scenarios and custom events)". */
export function regionBadgeTitle(changeCount: number): string {
  const changes = changeCount === 1 ? 'weather change' : 'weather changes'
  return `${changeCount} ${changes} this week (scenarios and custom events)`
}
