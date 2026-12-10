// Notifications in the chat thread: delivering one appends an assistant message (kind
// 'notification') that keeps its own title and text, and the latest one in the recent thread
// gives a follow-up its context (the routine occurrence it was about).
import { randomUUID } from 'node:crypto'
import { and, desc, eq } from 'drizzle-orm'
import type { RecentNotification } from '@/chat/types'
import { toMillis } from '@/core/time/local-time'
import type { Db, DbExecutor } from '../client'
import { messages, notifications, routines } from '../schema'
import { INSERTION_ORDER } from './messages'

export interface NotificationMessage {
  userId: string
  notificationId: string
  title: string
  body: string
  /** Simulated delivery time, ISO 8601. */
  at: string
}

export function appendNotificationMessage(db: DbExecutor, notification: NotificationMessage): void {
  db.insert(messages)
    .values({
      id: randomUUID(),
      userId: notification.userId,
      role: 'assistant',
      kind: 'notification',
      notificationId: notification.notificationId,
      title: notification.title,
      text: notification.body,
      createdAt: new Date(toMillis(notification.at)),
    })
    .run()
}

/**
 * The newest notification among the user's last `withinMessages` messages and its routine.
 * Null when there is none, or it (or its routine) was deleted since.
 */
export function recentNotification(
  db: Db,
  userId: string,
  withinMessages: number,
): RecentNotification | null {
  const recent = db
    .select({ kind: messages.kind, notificationId: messages.notificationId })
    .from(messages)
    .where(eq(messages.userId, userId))
    .orderBy(desc(INSERTION_ORDER))
    .limit(withinMessages)
    .all()
  const latest = recent.find((message) => message.kind === 'notification')
  if (latest?.notificationId == null) return null
  return notificationWithRoutine(db, userId, latest.notificationId)
}

function notificationWithRoutine(
  db: Db,
  userId: string,
  notificationId: string,
): RecentNotification | null {
  const row = db
    .select({
      kind: notifications.kind,
      occurrenceDate: notifications.occurrenceDate,
      routine: routines,
    })
    .from(notifications)
    .innerJoin(routines, eq(routines.id, notifications.routineId))
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
    .get()
  if (row === undefined) return null
  return {
    notificationId,
    kind: row.kind,
    routineId: row.routine.id,
    activityId: row.routine.activityId,
    startPlaceId: row.routine.startPlaceId,
    endPlaceId: row.routine.endPlaceId,
    durationMin: row.routine.durationMin,
    rrule: row.routine.rrule,
    occurrenceDate: row.occurrenceDate,
  }
}
