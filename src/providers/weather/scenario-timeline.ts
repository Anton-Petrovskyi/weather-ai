// A file scenario's story as the weather editor shows it: a row per forecast version with its
// status at the simulated now (past / current / next / later; base overlays "always"), the
// next version's overlays (the ghost blocks) and the dates of a week it touches. Pure; the
// version picking is the same pickForecastVersion the forecast uses.
import type { DateTime } from 'luxon'
import type {
  ScenarioSummary,
  ScenarioVersionRow,
  VersionStatus,
  WeekOverlay,
} from '@/lib/weather-editor-types'
import { addDays } from '@/lib/week-calendar'
import { nextForecastVersion, pickForecastVersion, versionsByIssueTime } from './overlays'
import type { Overlay, Scenario, ScenarioVersion } from './scenario-schema'

/** A next-version overlay with the scenario and issue time it belongs to. */
export interface UpcomingOverlay {
  scenarioId: string
  issuedAt: string
  overlay: Overlay
}

function toWeekOverlay({ from, to, set }: Overlay): WeekOverlay {
  return { from, to, set }
}

function versionStatus(
  version: ScenarioVersion,
  current: ScenarioVersion | undefined,
  next: ScenarioVersion | undefined,
): VersionStatus {
  if (version === current) return 'current'
  if (version === next) return 'next'
  return next === undefined || version.issuedAt < next.issuedAt ? 'past' : 'later'
}

/** The base overlays as an "always" row (if any), then every version in issue order. */
export function versionTimeline(scenario: Scenario, asOf: DateTime): ScenarioVersionRow[] {
  const current = pickForecastVersion(scenario, asOf)
  const next = nextForecastVersion(scenario, asOf)
  const base: ScenarioVersionRow[] =
    scenario.overlays.length === 0
      ? []
      : [{ issuedAt: null, status: 'always', overlays: scenario.overlays.map(toWeekOverlay) }]
  const versions = versionsByIssueTime(scenario).map((version) => ({
    issuedAt: version.issuedAt,
    status: versionStatus(version, current, next),
    overlays: version.overlays.map(toWeekOverlay),
  }))
  return [...base, ...versions]
}

/** The next version's overlays; none once the last version has been issued. */
export function upcomingOverlays(scenario: Scenario, asOf: DateTime): UpcomingOverlay[] {
  const next = nextForecastVersion(scenario, asOf)
  if (next === undefined) return []
  return next.overlays.map((overlay) => ({
    scenarioId: scenario.id,
    issuedAt: next.issuedAt,
    overlay,
  }))
}

/** True when the overlay's hours [from, to) overlap the local range [start, end). */
export function overlayTouches(
  overlay: Pick<Overlay, 'from' | 'to'>,
  start: string,
  end: string,
): boolean {
  return overlay.from < end && overlay.to > start
}

function allOverlays(scenario: Scenario): Overlay[] {
  return [...scenario.overlays, ...(scenario.versions ?? []).flatMap((version) => version.overlays)]
}

/** The given dates ("2027-06-15") that any overlay of the scenario touches, in any version. */
export function scenarioDays(scenario: Scenario, dates: readonly string[]): string[] {
  const overlays = allOverlays(scenario)
  return dates.filter((date) =>
    overlays.some((overlay) =>
      overlayTouches(overlay, `${date}T00:00`, `${addDays(date, 1)}T00:00`),
    ),
  )
}

/** The scenario's chips and popover for a week, or null when it does not touch the week. */
export function summarizeScenario(
  scenario: Scenario,
  weekDates: readonly string[],
  asOf: DateTime,
): ScenarioSummary | null {
  const days = scenarioDays(scenario, weekDates)
  if (days.length === 0) return null
  const { id, description } = scenario
  return { id, description, days, versions: versionTimeline(scenario, asOf) }
}
