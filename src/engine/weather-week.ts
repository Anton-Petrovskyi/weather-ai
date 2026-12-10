// The weather editor's week view for one region: the effective weather of every hour (the same
// layered model the forecast uses, versions as of the simulated now), every block that changes
// the fair-weather baseline (read-only scenario overlays and editable custom events,
// in layer order), the scenarios' chips and upcoming versions (weather-week-scenarios.ts), the
// user's routine occurrences starting in the region, and the region tabs with change counts.
import type { DateTime } from 'luxon'
import { describePlaceKind } from '@/core/places/place-summary'
import { parseLocalDateTime, toIsoString, toZonedDateTime } from '@/core/time/local-time'
import type { ForecastHour } from '@/core/weather/types'
import type {
  RegionTab,
  WeatherWeekView,
  WeekEvent,
  WeekEventSource,
  WeekHour,
  WeekRoutine,
} from '@/lib/weather-editor-types'
import { addDays, DAYS_PER_WEEK, HOURS_PER_DAY, weekDates, weekStartOf } from '@/lib/week-calendar'
import { customEventsIn, isCustomWeatherScenario } from '@/providers/weather/custom-weather'
import { demoScenarios } from '@/providers/weather/demo-state'
import { activeSourcedOverlays, type SourcedOverlay } from '@/providers/weather/overlays'
import { nearestRegion, REGIONS, type RegionId } from '@/providers/weather/regions'
import type { DemoDeps } from './demo-controls'
import { occurrencesOf } from './occurrences'
import type { EngineRepository, ListedPlace, PlaceRepository } from './types'
import { regionChangeCount, weekScenarios, weekUpcoming } from './weather-week-scenarios'

const LOCAL_MINUTE_FORMAT = "yyyy-MM-dd'T'HH:mm"

export interface WeatherWeekDeps {
  demo: DemoDeps
  places: PlaceRepository
}

export interface WeatherWeekRequest {
  regionId: RegionId
  /** Any date in the week; the view starts on its Monday. */
  weekStart: string
}

export function loadWeatherWeek(
  deps: WeatherWeekDeps,
  userId: string,
  request: WeatherWeekRequest,
): WeatherWeekView {
  const now = deps.demo.clock.now()
  const weekStart = weekStartOf(request.weekStart)
  const week = { regionId: request.regionId, weekStart }
  return {
    regionId: request.regionId,
    weekStart,
    now: toIsoString(now),
    nowLocal: localMinute(now),
    hours: weekHours(deps.demo, week, now),
    events: weekEvents(deps.demo, week, now),
    upcoming: weekUpcoming(deps.demo, week, now),
    scenarios: weekScenarios(deps.demo, week, now),
    routines: weekRoutines(deps.demo.engine.repo, userId, week),
    regions: regionTabs(deps.places.userPlaces(userId), (regionId) =>
      regionChangeCount(deps.demo, regionId, weekStart),
    ),
  }
}

interface Week {
  regionId: RegionId
  weekStart: string
}

/** London wall-clock "YYYY-MM-DDTHH:mm", as the editor's views use. */
export function localMinute(time: DateTime): string {
  return time.toFormat(LOCAL_MINUTE_FORMAT)
}

/** 7 × 24 wall-clock hour starts, so the grid has 24 rows on DST days too. */
function weekHourStarts(weekStart: string): DateTime[] {
  return weekDates(weekStart).flatMap((date) =>
    Array.from({ length: HOURS_PER_DAY }, (_, hour) =>
      parseLocalDateTime(`${date}T${String(hour).padStart(2, '0')}:00`),
    ),
  )
}

function weekHours(demo: DemoDeps, week: Week, now: DateTime): WeekHour[] {
  return demo.weekWeather
    .hoursAt(week.regionId, weekHourStarts(week.weekStart), now)
    .map(toWeekHour)
}

function toWeekHour({ tempC, rainProb, rainMm, windMph, gustMph, isDaylight }: ForecastHour) {
  return { tempC, rainProb, rainMm, windMph, gustMph, isDaylight }
}

/** Every overlay in effect at `now`, lowest layer first, that overlaps the week. */
function weekEvents(demo: DemoDeps, week: Week, now: DateTime): WeekEvent[] {
  const state = demo.readWeatherState()
  const scenarios = demoScenarios(demo.fileScenarios, state)
  const customIds = customEventsIn(state.customWeather, week.regionId).map((event) => event.id)
  const overlays = activeSourcedOverlays(scenarios, week.regionId, now)
  const weekEnd = `${addDays(week.weekStart, DAYS_PER_WEEK)}T00:00`
  return overlays
    .map((sourced, layer) => toWeekEvent(sourced, layer, overlays, customIds))
    .filter((event) => event.to > `${week.weekStart}T00:00` && event.from < weekEnd)
}

function toWeekEvent(
  sourced: SourcedOverlay,
  layer: number,
  all: readonly SourcedOverlay[],
  customIds: readonly string[],
): WeekEvent {
  const { from, to, set } = sourced.overlay
  const indexInScenario = all
    .slice(0, layer)
    .filter((other) => other.scenarioId === sourced.scenarioId).length
  const source = eventSource(sourced.scenarioId)
  const id =
    source.kind === 'custom'
      ? (customIds[indexInScenario] ?? `${sourced.scenarioId}#${indexInScenario}`)
      : `${sourced.scenarioId}#${indexInScenario}`
  return { id, from, to, set, source, layer }
}

function eventSource(scenarioId: string): WeekEventSource {
  if (isCustomWeatherScenario(scenarioId)) return { kind: 'custom' }
  return { kind: 'scenario', scenarioId }
}

/** The user's routine occurrences in the week whose start place is in the region. */
function weekRoutines(repo: EngineRepository, userId: string, week: Week): WeekRoutine[] {
  const from = toIsoString(parseLocalDateTime(week.weekStart))
  const to = toIsoString(parseLocalDateTime(addDays(week.weekStart, DAYS_PER_WEEK)))
  return repo
    .activeRoutines()
    .filter((routine) => routine.userId === userId)
    .filter((routine) => nearestRegion(routine.start.lat, routine.start.lon).id === week.regionId)
    .flatMap((routine) => occurrencesOf(routine, from, to))
    .map((due) => {
      const depart = toZonedDateTime(due.departAt)
      return {
        activityId: due.routine.activityId,
        label: due.routine.name,
        departAt: localMinute(depart),
        arriveAt: localMinute(depart.plus({ minutes: due.routine.durationMin })),
      }
    })
}

/** Every region, with the user's places in it ("Home", "Work", or a saved place's name). */
function regionTabs(
  places: readonly ListedPlace[],
  changeCount: (regionId: RegionId) => number,
): RegionTab[] {
  return REGIONS.map((region) => ({
    id: region.id,
    name: region.name,
    places: places.filter((place) => place.regionId === region.id).map(placeTabName),
    changeCount: changeCount(region.id),
  }))
}

function placeTabName(place: ListedPlace): string {
  return place.kind === 'home' || place.kind === 'work'
    ? describePlaceKind(place.kind)
    : place.label
}
