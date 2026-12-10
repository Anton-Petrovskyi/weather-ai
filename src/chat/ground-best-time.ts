// Grounding for "when's best?": which activity, where to read the forecast, how long the slot
// is and which day to search. Right after an alert it is that routine (its activity, place(s)
// and length) on the occurrence's day, from its planned start for "later". Otherwise it is the
// named activity on the named day, else the rest of today, at its routine's place when the
// user has one and named no other (its length too), else where grounding puts it.

import { placePhrase } from '@/core/answer/place-phrase'
import { type SearchDirection, searchDirectionIn } from '@/core/intent/follow-up-words'
import type { Intent } from '@/core/intent/schema'
import type { KnownPlace } from '@/core/places/types'
import { localDateOf, toIsoString } from '@/core/time/local-time'
import { resolveTimeRef } from '@/core/time/resolve'
import { type Grounding, type GroundingScope, ground, type ReadyGrounding } from './ground'
import { type NotifiedRoutine, notifiedRoutine } from './ground-trip'
import type { ChatActivity, ChatRoutine, PendingClarification, UserContext } from './types'

/** A slot's length when the activity has no routine to take it from. */
export const DEFAULT_BEST_TIME_MIN = 60

export interface BestTimeGrounding {
  status: 'ready'
  activity: ChatActivity
  /** Where the forecast is read: the place, or a ride's destination. */
  forecastPlace: KnownPlace
  /** "at Clapham Common", "Shoreditch → Clapham". */
  where: string
  /** The local day to search, YYYY-MM-DD. */
  date: string
  durationMin: number
  /** "later": no slot before this (the planned start). */
  notBefore: string | null
  /** "earlier" / "later": among equally good slots, the one nearest this wins. */
  nearTo: string | null
  /** The alert's routine, which the answer offers to move; null for any other question. */
  routineId: string | null
}

export function groundBestTime(
  scope: GroundingScope,
  intent: Intent,
  answered: PendingClarification | null,
): BestTimeGrounding | Exclude<Grounding, ReadyGrounding> {
  const { conversation } = scope
  const routine = notifiedRoutine(conversation, intent)
  if (routine !== null) return groundNotifiedRoutine(routine, intent, toIsoString(conversation.now))
  const direction = searchDirectionIn(intent.timeRef)
  const dayIntent = direction === null ? intent : { ...intent, timeRef: null }
  const grounding = ground(scope, dayIntent, answered)
  if (grounding.status !== 'ready') return grounding
  return groundNamedActivity(grounding, conversation.context)
}

function groundNotifiedRoutine(
  routine: NotifiedRoutine,
  intent: Intent,
  now: string,
): BestTimeGrounding {
  const direction = searchDirectionIn(intent.timeRef)
  const { start, end } = routine.trip
  return {
    status: 'ready',
    activity: routine.activity,
    forecastPlace: end,
    where: start.id === end.id ? placePhrase(start.label) : `${start.label} → ${end.label}`,
    date: searchDate(intent.timeRef, direction, routine.departAt, now),
    durationMin: routine.trip.durationMin,
    ...searchAnchors(direction, routine.departAt),
    routineId: routine.routineId,
  }
}

/** The occurrence's day, unless the user named another ("when's best tomorrow?"). */
function searchDate(
  timeRef: string | null,
  direction: SearchDirection | null,
  departAt: string,
  now: string,
): string {
  const named = direction === null ? resolveTimeRef(timeRef, now) : null
  if (timeRef === null || named === null) return localDateOf(departAt)
  return localDateOf(named.window.start)
}

/** "later" searches from the planned start; either direction prefers slots near it. */
function searchAnchors(
  direction: SearchDirection | null,
  departAt: string,
): Pick<BestTimeGrounding, 'notBefore' | 'nearTo'> {
  return {
    notBefore: direction === 'later' ? departAt : null,
    nearTo: direction === null ? null : departAt,
  }
}

function groundNamedActivity(grounding: ReadyGrounding, context: UserContext): BestTimeGrounding {
  const { activity, time } = grounding
  const routine = context.routines.find((candidate) => candidate.activityId === activity.id)
  const place = placeFor(grounding, routine ?? null, context.places)
  return {
    status: 'ready',
    activity,
    forecastPlace: place,
    where: placePhrase(place.label),
    date: localDateOf(time.window.start),
    durationMin: routine?.durationMin ?? DEFAULT_BEST_TIME_MIN,
    notBefore: null,
    nearTo: null,
    routineId: null,
  }
}

/** The routine's place when the user named none (swimming: the lido, not home). */
function placeFor(
  grounding: ReadyGrounding,
  routine: ChatRoutine | null,
  places: readonly KnownPlace[],
): KnownPlace {
  if (grounding.placeNamed || routine === null) return grounding.place
  return places.find((place) => place.id === routine.startPlaceId) ?? grounding.place
}
