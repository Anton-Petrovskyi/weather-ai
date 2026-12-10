// Applies scenario overlays to forecast hours. Base overlays always apply; on top of them comes
// the latest scenario version issued at or before asOf, which is how a forecast can "change its
// mind" as simulated time moves on (the flip-flop scenario).
import { DateTime } from 'luxon'
import {
  parseLocalDateTime,
  startOfHour,
  toIsoString,
  toZonedDateTime,
} from '@/core/time/local-time'
import type { ForecastHour } from '@/core/weather/types'
import type { RegionId } from './regions'
import type { Overlay, Scenario, ScenarioVersion } from './scenario-schema'

type HourFields = Overlay['set']

function issueTimeMillis(version: ScenarioVersion): number {
  return parseLocalDateTime(version.issuedAt).toMillis()
}

/** The scenario's versions, earliest issue first (files may list them in any order). */
export function versionsByIssueTime(scenario: Scenario): ScenarioVersion[] {
  return [...(scenario.versions ?? [])].sort(
    (first, second) => issueTimeMillis(first) - issueTimeMillis(second),
  )
}

/** The latest version issued at or before asOf, or undefined if none was issued yet. */
export function pickForecastVersion(
  scenario: Scenario,
  asOf: DateTime,
): ScenarioVersion | undefined {
  return versionsByIssueTime(scenario)
    .filter((version) => issueTimeMillis(version) <= asOf.toMillis())
    .at(-1)
}

/** The first version issued after asOf: what the forecast will say next, if anything. */
export function nextForecastVersion(
  scenario: Scenario,
  asOf: DateTime,
): ScenarioVersion | undefined {
  return versionsByIssueTime(scenario).find((version) => issueTimeMillis(version) > asOf.toMillis())
}

function scenariosFor(scenarios: readonly Scenario[], regionId: RegionId): Scenario[] {
  return scenarios.filter((scenario) => scenario.regionId === regionId)
}

/** An overlay with the scenario it comes from (the weather editor shows where a block is from). */
export interface SourcedOverlay {
  scenarioId: string
  overlay: Overlay
}

/** Overlays in the order they apply: each scenario's base overlays, then its picked version. */
export function activeOverlays(
  scenarios: readonly Scenario[],
  regionId: RegionId,
  asOf: DateTime,
): Overlay[] {
  return activeSourcedOverlays(scenarios, regionId, asOf).map((sourced) => sourced.overlay)
}

/** activeOverlays, each tagged with its scenario id. */
export function activeSourcedOverlays(
  scenarios: readonly Scenario[],
  regionId: RegionId,
  asOf: DateTime,
): SourcedOverlay[] {
  return scenariosFor(scenarios, regionId).flatMap((scenario) =>
    [...scenario.overlays, ...(pickForecastVersion(scenario, asOf)?.overlays ?? [])].map(
      (overlay) => ({ scenarioId: scenario.id, overlay }),
    ),
  )
}

/**
 * When the forecast was issued: the newest picked version, or asOf floored to the hour if that
 * is later. A real tower API reissues every few minutes even when nothing changed, so the mock
 * reissues hourly too; otherwise an unchanged forecast would look stale to shouldNotify.
 */
export function forecastIssuedAt(
  scenarios: readonly Scenario[],
  regionId: RegionId,
  asOf: DateTime,
): string {
  const versionIssueTimes = scenariosFor(scenarios, regionId)
    .map((scenario) => pickForecastVersion(scenario, asOf)?.issuedAt)
    .filter((issuedAt) => issuedAt !== undefined)
    .map(parseLocalDateTime)
  const hourlyReissue = startOfHour(asOf)
  return toIsoString(DateTime.max(hourlyReissue, ...versionIssueTimes))
}

/**
 * The forecast is hourly, so an overlay sets every hour it overlaps, even partly: a 17:15–17:45
 * custom shower makes the 17:00 hour rainy. File scenarios use whole hours, where this is the
 * same as "the hour starts inside the overlay"; custom events may use quarter hours.
 */
function overlayCoversHour(overlay: Overlay, hourStart: DateTime): boolean {
  const hourEnd = hourStart.plus({ hours: 1 })
  return parseLocalDateTime(overlay.from) < hourEnd && hourStart < parseLocalDateTime(overlay.to)
}

/**
 * Merges overlay fields into an hour. If an overlay sets the wind but not the gusts, gusts keep
 * their baseline ratio to the wind, so a calmer overlay never leaves stray strong gusts behind.
 */
export function applyHourFields(hour: ForecastHour, fields: HourFields): ForecastHour {
  const merged = { ...hour, ...fields }
  if (fields.windMph === undefined || fields.gustMph !== undefined) return merged
  const gustRatio = hour.windMph > 0 ? hour.gustMph / hour.windMph : 1
  return { ...merged, gustMph: Math.round(fields.windMph * gustRatio) }
}

function applyOverlaysToHour(hour: ForecastHour, overlays: readonly Overlay[]): ForecastHour {
  const hourStart = toZonedDateTime(hour.time)
  return overlays.reduce(
    (current, overlay) =>
      overlayCoversHour(overlay, hourStart) ? applyHourFields(current, overlay.set) : current,
    hour,
  )
}

export function applyOverlays(
  hours: readonly ForecastHour[],
  overlays: readonly Overlay[],
): ForecastHour[] {
  return hours.map((hour) => applyOverlaysToHour(hour, overlays))
}
