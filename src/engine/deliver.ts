// Steps 5–6 of a tick: write the notification (dedup_key UNIQUE) BEFORE delivering it, then
// deliver. With NOTIFY=feed, delivering means marking it delivered and appending it to the
// user's chat thread, in one transaction, so they can reply to it.
// A conflicting insert means another tick already sent it: nothing is delivered twice.
import { randomUUID } from 'node:crypto'
import type { DateTime } from 'luxon'
import type { NotificationKind } from '@/core/notify/dedup-key'
import type { LatestScore } from '@/core/notify/should-notify'
import { renderNotification } from '@/core/notify/templates'
import { toIsoString } from '@/core/time/local-time'
import type { DueOccurrence } from './occurrences'
import type { EngineRepository, NewNotification } from './types'

export interface SendRequest {
  due: DueOccurrence
  kind: NotificationKind
  dedupKey: string
  latest: LatestScore
}

/** True if this call inserted and delivered the notification. */
export function persistAndDeliver(
  repo: EngineRepository,
  request: SendRequest,
  now: DateTime,
): boolean {
  const notification = buildNotification(request, now)
  if (!repo.insertNotificationIfNew(notification)) return false
  repo.deliverToChat(notification)
  return true
}

function buildNotification(request: SendRequest, now: DateTime): NewNotification {
  const { due, kind, latest } = request
  const text = renderNotification({
    kind,
    routineName: due.routine.name,
    activityName: due.routine.activityName,
    route: due.routine.routePhrase,
    departAt: due.departAt,
    score: latest.score,
  })
  return {
    id: randomUUID(),
    userId: due.routine.userId,
    routineId: due.routine.id,
    activityId: due.routine.activityId,
    occurrenceDate: due.occurrenceDate,
    kind,
    dedupKey: request.dedupKey,
    ...text,
    risk: latest.score.risk,
    rainStartsAt: latest.score.times.rainStartsAt,
    createdAt: toIsoString(now),
  }
}
