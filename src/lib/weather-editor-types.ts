// What the weather editor's server functions (src/server/weather-editor.ts) send to the UI:
// plain JSON-serialisable shapes. Local times are London wall-clock "YYYY-MM-DDTHH:mm".
// Unions from src/core are type-only imports (erased at build): no core code reaches the client.
import type { NotificationKind } from '@/core/notify/dedup-key'
import type { QuietCode } from '@/core/notify/explain-effect'
import type { RegionId } from '@/providers/weather/regions'
import type { CustomWeatherFields, CustomWeatherInput } from './custom-weather'

/** The effective weather of one hour (baseline + every layer in effect at the simulated now). */
export interface WeekHour {
  tempC: number
  rainProb: number
  rainMm: number
  windMph: number
  gustMph: number
  isDaylight: boolean
}

/** Where a block on the calendar comes from: only custom events can be edited. */
export type WeekEventSource = { kind: 'custom' } | { kind: 'scenario'; scenarioId: string }

/** One block on the calendar: a custom event or an overlay of a scenario. */
export interface WeekEvent {
  /** The custom event's id, or "<scenarioId>#<n>" for a read-only overlay. */
  id: string
  from: string
  to: string
  set: CustomWeatherFields
  source: WeekEventSource
  /** Position in the weather model's layers: where events overlap, the higher layer wins. */
  layer: number
}

/** An overlay's hours and numbers. */
export interface WeekOverlay {
  from: string
  to: string
  set: CustomWeatherFields
}

/**
 * A ghost block: an overlay of an active scenario's NEXT forecast version, issued after the
 * simulated now. It shows what is coming and never changes the effective weather.
 */
export interface UpcomingBlock extends WeekOverlay {
  /** "<scenarioId>@<issuedAt>#<n>" */
  id: string
  scenarioId: string
  /** When that version will be issued, local "YYYY-MM-DDTHH:mm". */
  issuedAt: string
}

/**
 * Where a forecast version stands at the simulated now: base overlays apply "always"; versions
 * are "past", "current" (the one in effect), "next" (the ghost blocks) or "later".
 */
export type VersionStatus = 'always' | 'past' | 'current' | 'next' | 'later'

/** One row of a scenario's version timeline. */
export interface ScenarioVersionRow {
  /** Local "YYYY-MM-DDTHH:mm"; null for base overlays, which apply whatever the issue time. */
  issuedAt: string | null
  status: VersionStatus
  overlays: WeekOverlay[]
}

/** An active file scenario touching the shown week in the shown region: its chips and popover. */
export interface ScenarioSummary {
  id: string
  description: string
  /** The dates of the week ("2027-06-15") any of its overlays touch, in any version. */
  days: string[]
  versions: ScenarioVersionRow[]
}

/** A routine occurrence that week, starting in the shown region (the outlined bar). */
export interface WeekRoutine {
  activityId: string
  /** "Ride home" */
  label: string
  departAt: string
  arriveAt: string
}

/** A region tab: "London · Home, Work". */
export interface RegionTab {
  id: string
  name: string
  /** The user's places in the region: "Home", "Work" or a saved place's name. */
  places: string[]
  /** Active scenarios plus custom events changing the region's weather in the shown week. */
  changeCount: number
}

export interface WeatherWeekView {
  regionId: string
  /** The Monday, "2027-06-14". */
  weekStart: string
  /** Simulated now, ISO 8601, and the same as local "YYYY-MM-DDTHH:mm". */
  now: string
  nowLocal: string
  /** 7 × 24 hours, Monday 00:00 first (index = day × 24 + hour). */
  hours: WeekHour[]
  /** Blocks overlapping the week, lowest layer first. */
  events: WeekEvent[]
  /** Ghost blocks of the active scenarios' next forecast versions. */
  upcoming: UpcomingBlock[]
  /** Active file scenarios touching the week in this region, in file order. */
  scenarios: ScenarioSummary[]
  routines: WeekRoutine[]
  regions: RegionTab[]
}

/**
 * What the event popover previews: an unsaved custom event (new or edited), or a 🔒 scenario
 * block (`locked`), which is already in the weather and is previewed as it is (`set` unused).
 */
export type EffectDraft = Omit<CustomWeatherInput, 'regionId'> & {
  regionId: RegionId
  locked?: boolean
}

/** What a routine occurrence would get: an alert at a tick, or one reason it stays quiet. */
export type EffectOutcome =
  | {
      outcome: 'alert'
      kind: NotificationKind
      /** The tick it would be sent at. */
      at: string
      risk: number
    }
  | { outcome: 'quiet'; code: QuietCode; reason: string }

/** One line of the popover's "Effect on your routines". */
export interface RoutineEffectView {
  routineId: string
  activityId: string
  /** "Swimming" */
  name: string
  departAt: string
  effect: EffectOutcome
}

/** The preview, or why the draft cannot be saved (the same message Save would give). */
export type WeatherEffectPreview = { problem: string } | { effects: RoutineEffectView[] }
