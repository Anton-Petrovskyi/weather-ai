// Types of the proactive engine: what it needs from the database (EngineRepository and the
// panels' repositories: plain data, no Drizzle types) and what a tick reports. Implemented in
// src/db/repositories, injected via src/server/deps.ts, so the engine is testable on an
// in-memory database.
import type { DateTime } from 'luxon'
import type { Thresholds } from '@/core/activities/thresholds'
import type { NotificationKind } from '@/core/notify/dedup-key'
import type { SentNotification } from '@/core/notify/should-notify'
import type { NewPlaceSpec } from '@/core/places/new-place'
import type { PlaceKind } from '@/core/places/types'
import type { NamedPlace } from '@/core/routines/routine-summary'
import type { ForecastHour } from '@/core/weather/types'
import type { TickDecisionView } from '@/lib/proactive-types'
import type { RegionId } from '@/providers/weather/regions'
import type { WeatherProvider } from '@/providers/weather/weather-provider'

export interface PlacePoint {
  label: string
  lat: number
  lon: number
}

/** An active routine with its places resolved, ready to be watched. */
export interface WatchedRoutine {
  id: string
  userId: string
  activityId: string
  /** "Cycling commute", "Soccer". */
  activityName: string
  /** "Ride home" (or the activity's name for a routine saved from chat). */
  name: string
  rrule: string
  durationMin: number
  start: PlacePoint
  /** Same as `start` for a routine that stays in one place. */
  end: PlacePoint
  /** "Shoreditch → Clapham" */
  route: string
  /** The route in a sentence: "Shoreditch → Clapham", or "at Clapham Common" for one place. */
  routePhrase: string
  /** "Ride home · Shoreditch → Clapham" */
  label: string
}

/** One of the user's routines, active or paused, ready to score (the weather editor's preview). */
export interface UserRoutine extends WatchedRoutine {
  /** false = paused: the engine doesn't watch it. */
  active: boolean
}

/** The user's settings for the routine's activity: merged thresholds and warn level. */
export interface RoutineContext {
  thresholds: Thresholds
  warnAt: number
}

/** One of the user's routines, active or paused, with what the routines panel shows. */
export interface ListedRoutine extends RoutineContext {
  id: string
  /** "Ride home" (or the activity's name for a routine saved from chat). */
  name: string
  activityName: string
  active: boolean
  rrule: string
  durationMin: number
  start: NamedPlace
  end: NamedPlace | null
}

/** The routines panel's reads and writes. Each write returns false for another user's id. */
export interface RoutineRepository {
  userRoutines(userId: string): ListedRoutine[]
  setRoutineActive(userId: string, routineId: string, active: boolean): boolean
  /** Deletes the routine together with its notifications and their feedback, atomically. */
  deleteRoutine(userId: string, routineId: string): boolean
  /** Deletes all the user's routines (active and paused) the same way, in one transaction;
   * returns how many. */
  deleteAllRoutines(userId: string): number
}

/** A place for the places panel, with the user's routines (active or paused) that use it. */
export interface ListedPlace {
  id: string
  label: string
  kind: PlaceKind
  aliases: string[]
  /** "SW4 0AA" or "SE1"; null for a place saved without one. */
  postcode: string | null
  regionId: string
  /** Names of the user's routines that start or end here. */
  usedBy: string[]
}

/** The places panel's reads and writes, scoped to one user. */
export interface PlaceRepository {
  /** The user's home, work and saved places, in that order. */
  userPlaces(userId: string): ListedPlace[]
  /** Places anyone can ask about (no owner). */
  publicPlaces(userId: string): ListedPlace[]
  /** Inserts a `saved` place; returns its id. */
  insertSavedPlace(userId: string, place: NewPlaceSpec): string
  /** Deletes one of the user's `saved` places; false for anything else. */
  deleteSavedPlace(userId: string, placeId: string): boolean
  /** Deletes those of the ids that are the user's `saved` places, at once; returns how many. */
  deleteSavedPlaces(userId: string, placeIds: readonly string[]): number
}

export interface NewNotification {
  id: string
  userId: string
  routineId: string
  activityId: string
  /** The occurrence's London date, YYYY-MM-DD. */
  occurrenceDate: string
  kind: NotificationKind
  dedupKey: string
  title: string
  body: string
  risk: number
  rainStartsAt: string | undefined
  /** Simulated time, ISO 8601. */
  createdAt: string
}

export interface EngineRepository {
  activeRoutines(): WatchedRoutine[]
  /** All the user's routines, active and paused. */
  userRoutines(userId: string): UserRoutine[]
  routineContext(routine: WatchedRoutine): RoutineContext
  /** Sent for this occurrence, oldest first. */
  notificationsForOccurrence(routineId: string, occurrenceDate: string): SentNotification[]
  /** 'warn' notifications created on this London date, any routine. */
  warningsSentToday(userId: string, localDate: string): number
  /** INSERT … ON CONFLICT(dedup_key) DO NOTHING: true only if this call inserted the row. */
  insertNotificationIfNew(notification: NewNotification): boolean
  /**
   * Delivers an inserted notification: marks it delivered and appends it to the user's chat
   * thread as an assistant message, in one transaction (both or neither).
   */
  deliverToChat(notification: NewNotification): void
}

export interface TickDeps {
  repo: EngineRepository
  weather: WeatherProvider
}

export interface TickResult {
  /** Simulated time of the tick, ISO 8601. */
  at: string
  /** Routine occurrences evaluated. */
  evaluated: number
  sent: number
  decisions: TickDecisionView[]
}

/** The weather model for any hours of a region: what the weather editor's grid shows. */
export interface WeekWeatherSource {
  /** The effective weather at these hour starts, with scenario versions as issued at asOf. */
  hoursAt(regionId: RegionId, hourStarts: readonly DateTime[], asOf: DateTime): ForecastHour[]
}
