// The demo panel's "Today" card: each routine occurring on today's London date, where it stands
// (watching → heads-up sent / all clear → done) and a one-line outlook from a fresh score.
// Read-only: it never sends anything.
import type { DateTime } from 'luxon'
import { clockTime } from '@/core/answer/format'
import {
  describeDeparted,
  describeOutlook,
  type OccurrenceStatus,
  occurrenceStatus,
} from '@/core/notify/today-status'
import { startOfLocalDay, toIsoString, toMillis } from '@/core/time/local-time'
import type { TodayRoutine } from '@/lib/proactive-types'
import { assessOccurrence, type DueOccurrence, occurrencesOf } from './occurrences'
import type { TickDeps } from './types'

export async function todayRoutines(deps: TickDeps, now: DateTime): Promise<TodayRoutine[]> {
  const dayStart = startOfLocalDay(now)
  const from = toIsoString(dayStart)
  const to = toIsoString(dayStart.plus({ days: 1 }))
  const occurrences = deps.repo
    .activeRoutines()
    .flatMap((routine) => occurrencesOf(routine, from, to))
    .sort((first, second) => toMillis(first.departAt) - toMillis(second.departAt))
  return Promise.all(occurrences.map((due) => todayRoutine(deps, due, now)))
}

async function todayRoutine(
  deps: TickDeps,
  due: DueOccurrence,
  now: DateTime,
): Promise<TodayRoutine> {
  const sent = deps.repo.notificationsForOccurrence(due.routine.id, due.occurrenceDate)
  const status = occurrenceStatus({
    departAt: due.departAt,
    now: toIsoString(now),
    lastSentKind: sent.at(-1)?.kind ?? null,
  })
  return {
    routineId: due.routine.id,
    label: due.routine.label,
    departTime: clockTime(due.departAt),
    status,
    detail: await detailFor(deps, due, status, now),
  }
}

async function detailFor(
  deps: TickDeps,
  due: DueOccurrence,
  status: OccurrenceStatus,
  now: DateTime,
): Promise<string> {
  if (status === 'done') return describeDeparted(due.departAt)
  const { thresholds } = deps.repo.routineContext(due.routine)
  const latest = await assessOccurrence(deps.weather, due, thresholds, now)
  return describeOutlook(latest.score, due.departAt, due.routine.activityName)
}
