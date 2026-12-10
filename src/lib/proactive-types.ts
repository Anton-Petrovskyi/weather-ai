// The data the proactive server functions (src/server/demo.ts, routines.ts, places.ts)
// send to the UI (DemoPanel, TodayCard, RoutinesPanel, PlacesPanel): plain
// JSON-serialisable shapes, plus the forecast preset list. Unions come from src/core as
// type-only imports (erased at build), so the client bundle gets no core, db or zod code from here.
import type { NotificationKind } from '@/core/notify/dedup-key'
import type { OccurrenceStatus } from '@/core/notify/today-status'

export type { NotificationKind, OccurrenceStatus }

export interface TodayRoutine {
  routineId: string
  label: string
  /** Local "HH:mm". */
  departTime: string
  status: OccurrenceStatus
  /**
   * One short line, e.g. "Rain likely during the ride (~90%)", "Rain from 18:15 (~70%)",
   * "Looks dry" or "Set off at 17:45".
   */
  detail: string
}

/** One row of the "Your routines" panel: every field is ready-to-show text. */
export interface RoutineView {
  id: string
  /** "Ride home" (or the activity's name for a routine saved from chat). */
  name: string
  /** false = paused: the engine doesn't watch it. */
  active: boolean
  /** "Cycling commute" */
  activity: string
  /** "Mon–Fri 17:45" */
  schedule: string
  /** "35 min" */
  duration: string
  /** "Work (Shoreditch) → Home (Clapham)" */
  route: string
  /** "Next: Tue 15 Jun 17:45"; null while paused. */
  next: string | null
  /** "Counts as bad: rain chance over 30%, below 2°C, wind over 20 mph · Heads-up if rain is ≥ 60% likely during the trip" */
  alerts: string
}

/** One row of the "Your places" panel: every field is ready-to-show text. */
export interface PlaceView {
  id: string
  /** "Clapham", "Gym" */
  label: string
  /** "Home", "Work", "Saved" or "Public" */
  kind: string
  /** '"home", "my place"': other names the chat understands; null when there are none. */
  aliases: string | null
  /** "SW4 (Clapham) · London forecast" */
  location: string
  /** "Used by: Ride home" or "Not used by any routine" */
  usage: string
  /** Only saved places can be deleted: the chat's "home" and "work" need those two. */
  deletable: boolean
}

/** A postcode the add-place form offers: { code: "SE1", label: "SE1 · Southwark" }. */
export interface PostcodeOption {
  code: string
  label: string
}

export interface PlacesView {
  own: PlaceView[]
  public: PlaceView[]
  postcodes: PostcodeOption[]
}

export interface TickDecisionView {
  /** Simulated time of the tick that made the decision, ISO 8601. */
  at: string
  routineLabel: string
  /** "sent warn" or "skip (actionable): too early: 75 min to go (max 60)". */
  decision: string
}

export interface TickSummary {
  /** Simulated time of the (last) tick, ISO 8601. */
  at: string
  ticks: number
  sent: number
  decisions: TickDecisionView[]
}

export interface ScenarioOption {
  id: string
  description: string
}

export interface DemoState {
  /** Simulated now, ISO 8601. */
  now: string
  scenarios: ScenarioOption[]
  activeScenarioIds: string[]
  today: TodayRoutine[]
  lastTick: TickSummary | null
}

/** A saved place "Clear places" kept because routines still start or end there. */
export interface KeptPlace {
  label: string
  /** Names of the routines using it: "Soccer". */
  usedBy: string[]
}

/** What one of the Demo panel's "Start from scratch" buttons removed (and kept). */
export type ClearOutcome =
  | { cleared: 'weather'; events: number; scenarios: number }
  | { cleared: 'routines'; routines: number }
  | { cleared: 'places'; places: number; kept: KeptPlace[] }

export interface DemoClearResult {
  state: DemoState
  outcome: ClearOutcome
}
