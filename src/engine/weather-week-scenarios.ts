// The weather editor's scenario view of a week: a summary per active file scenario touching the
// region (day chips, version timeline), the ghost blocks of each active scenario's next forecast
// version, and per region the number of weather changes (active scenarios + custom events) that
// week, for the region tab badges. The pure version logic is in providers/weather/scenario-timeline.
import type { DateTime } from 'luxon'
import type { ScenarioSummary, UpcomingBlock } from '@/lib/weather-editor-types'
import { addDays, DAYS_PER_WEEK, weekDates } from '@/lib/week-calendar'
import { isCustomWeatherScenario } from '@/providers/weather/custom-weather'
import { demoScenarios } from '@/providers/weather/demo-state'
import type { RegionId } from '@/providers/weather/regions'
import type { Scenario } from '@/providers/weather/scenario-schema'
import {
  overlayTouches,
  scenarioDays,
  summarizeScenario,
  type UpcomingOverlay,
  upcomingOverlays,
} from '@/providers/weather/scenario-timeline'
import type { DemoDeps } from './demo-controls'

export interface ScenarioWeek {
  regionId: RegionId
  weekStart: string
}

function weekBounds(weekStart: string): { start: string; end: string } {
  return { start: `${weekStart}T00:00`, end: `${addDays(weekStart, DAYS_PER_WEEK)}T00:00` }
}

function activeScenariosIn(demo: DemoDeps, regionId: RegionId): Scenario[] {
  const { activeScenarioIds } = demo.readWeatherState()
  return demo.fileScenarios.filter(
    (scenario) => scenario.regionId === regionId && activeScenarioIds.includes(scenario.id),
  )
}

/** Every active file scenario of the region touching the week, in file order. */
export function weekScenarios(
  demo: DemoDeps,
  week: ScenarioWeek,
  now: DateTime,
): ScenarioSummary[] {
  const dates = weekDates(week.weekStart)
  return activeScenariosIn(demo, week.regionId)
    .map((scenario) => summarizeScenario(scenario, dates, now))
    .filter((summary): summary is ScenarioSummary => summary !== null)
}

/** Ghost blocks: the next version of every active file scenario, overlapping the week. */
export function weekUpcoming(demo: DemoDeps, week: ScenarioWeek, now: DateTime): UpcomingBlock[] {
  const { start, end } = weekBounds(week.weekStart)
  return activeScenariosIn(demo, week.regionId)
    .flatMap((scenario) => upcomingOverlays(scenario, now).map(toUpcomingBlock))
    .filter((block) => overlayTouches(block, start, end))
}

function toUpcomingBlock(upcoming: UpcomingOverlay, index: number): UpcomingBlock {
  const { scenarioId, issuedAt, overlay } = upcoming
  const { from, to, set } = overlay
  return { id: `${scenarioId}@${issuedAt}#${index}`, scenarioId, issuedAt, from, to, set }
}

/**
 * Weather changes in the region that week: one per active file scenario that touches it, plus
 * one per custom event (they share one runtime scenario per region).
 */
export function regionChangeCount(demo: DemoDeps, regionId: RegionId, weekStart: string): number {
  const { start, end } = weekBounds(weekStart)
  const dates = weekDates(weekStart)
  return demoScenarios(demo.fileScenarios, demo.readWeatherState())
    .filter((scenario) => scenario.regionId === regionId)
    .reduce((count, scenario) => count + changesIn(scenario, dates, start, end), 0)
}

function changesIn(scenario: Scenario, dates: string[], start: string, end: string): number {
  if (isCustomWeatherScenario(scenario.id)) {
    return scenario.overlays.filter((overlay) => overlayTouches(overlay, start, end)).length
  }
  return scenarioDays(scenario, dates).length > 0 ? 1 : 0
}
