// Turns the routine the user described ("I cycle to work Mon–Fri at 8:15") into what the
// routines table stores: an RRULE, resolved place ids and a ride duration.
import type { RoutineDraft } from '../intent/schema'
import { formatWeeklyRule } from './routine-rule'

/** Most commutes in the POC are a half-hour ride; used when the user gave no duration. */
export const DEFAULT_RIDE_MIN = 30

export interface RoutineSpec {
  rrule: string
  startPlaceId: string
  endPlaceId: string | null
  durationMin: number
  /** Local departure time, 24h "HH:mm". */
  departTime: string
}

export type RoutineFromDraftResult =
  | { status: 'ok'; routine: RoutineSpec }
  | { status: 'unknown_place'; label: string }

/** Maps a place label from the user ("work", "Clapham") to a place id, or null if unknown. */
export type ResolvePlaceLabel = (label: string) => string | null

export function routineFromDraft(
  draft: RoutineDraft,
  resolveLabel: ResolvePlaceLabel,
): RoutineFromDraftResult {
  const startPlaceId = resolveLabel(draft.fromPlace)
  if (startPlaceId === null) return { status: 'unknown_place', label: draft.fromPlace }
  const endPlaceId = draft.toPlace === null ? null : resolveLabel(draft.toPlace)
  if (draft.toPlace !== null && endPlaceId === null) {
    return { status: 'unknown_place', label: draft.toPlace }
  }
  const routine: RoutineSpec = {
    rrule: ruleFor(draft),
    startPlaceId,
    endPlaceId,
    durationMin: draft.durationMin ?? DEFAULT_RIDE_MIN,
    departTime: draft.time,
  }
  return { status: 'ok', routine }
}

function ruleFor(draft: RoutineDraft): string {
  const [hour, minute] = draft.time.split(':').map(Number)
  return formatWeeklyRule({ days: draft.days, hour: hour ?? 0, minute: minute ?? 0 })
}
