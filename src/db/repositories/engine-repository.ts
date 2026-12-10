// The SQLite-backed EngineRepository: active (or a user's) routines, thresholds and warn level,
// and the notifications table. The row is inserted (dedup_key UNIQUE, conflict = no-op)
// before it is delivered, so a repeated tick or a restart never sends the same alert twice.
// Delivering appends it to the user's chat thread (thread-notifications.ts).
import { and, asc, eq, gte, lt, sql } from 'drizzle-orm'
import type { SentNotification } from '@/core/notify/should-notify'
import { isoFromMillis, startOfLocalDate, toMillis } from '@/core/time/local-time'
import type { EngineRepository, NewNotification } from '@/engine/types'
import type { Db, DbExecutor } from '../client'
import { notifications } from '../schema'
import { loadRoutineContext } from './routine-context'
import { loadActiveRoutines, loadUserRoutines } from './routines'
import { appendNotificationMessage } from './thread-notifications'

export function createEngineRepository(db: Db): EngineRepository {
  return {
    activeRoutines: () => loadActiveRoutines(db),
    userRoutines: (userId) => loadUserRoutines(db, userId),
    routineContext: (routine) => loadRoutineContext(db, routine),
    notificationsForOccurrence: (routineId, date) =>
      notificationsForOccurrence(db, routineId, date),
    warningsSentToday: (userId, localDate) => warningsSentToday(db, userId, localDate),
    insertNotificationIfNew: (notification) => insertNotificationIfNew(db, notification),
    deliverToChat: (notification) => db.transaction((tx) => deliverToChat(tx, notification)),
  }
}

function notificationsForOccurrence(
  db: Db,
  routineId: string,
  occurrenceDate: string,
): SentNotification[] {
  const rows = db
    .select()
    .from(notifications)
    .where(
      and(eq(notifications.routineId, routineId), eq(notifications.occurrenceDate, occurrenceDate)),
    )
    .orderBy(asc(notifications.createdAt), asc(sql`rowid`))
    .all()
  return rows.map((row) => ({
    kind: row.kind,
    createdAt: isoFromMillis(row.createdAt.getTime()),
    risk: row.risk,
    rainStartsAt: row.rainStartsAt ?? undefined,
  }))
}

function warningsSentToday(db: Db, userId: string, localDate: string): number {
  const dayStart = startOfLocalDate(localDate)
  const [result] = db
    .select({ count: sql<number>`count(*)` })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.kind, 'warn'),
        gte(notifications.createdAt, dayStart.toJSDate()),
        lt(notifications.createdAt, dayStart.plus({ days: 1 }).toJSDate()),
      ),
    )
    .all()
  return result?.count ?? 0
}

function insertNotificationIfNew(db: Db, notification: NewNotification): boolean {
  const result = db
    .insert(notifications)
    .values({
      ...notification,
      rainStartsAt: notification.rainStartsAt ?? null,
      status: 'pending',
      createdAt: new Date(toMillis(notification.createdAt)),
    })
    .onConflictDoNothing({ target: notifications.dedupKey })
    .run()
  return result.changes === 1
}

function deliverToChat(db: DbExecutor, notification: NewNotification): void {
  db.update(notifications)
    .set({ status: 'delivered', deliveredAt: new Date(toMillis(notification.createdAt)) })
    .where(eq(notifications.id, notification.id))
    .run()
  appendNotificationMessage(db, {
    userId: notification.userId,
    notificationId: notification.id,
    title: notification.title,
    body: notification.body,
    at: notification.createdAt,
  })
}
