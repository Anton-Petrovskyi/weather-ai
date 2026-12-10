// Chat messages: saving both sides of the conversation and reading it back. An assistant
// message carries its reply payload (kind, hourly strip, pending action, clarification, trace)
// so a reload restores the cards; a notification message carries its title, and its rating
// comes from the feedback table. Timestamps are simulated time (the caller passes the Clock's
// "now"); the order is insertion order (SQLite rowid), which is the order things happened.
import { randomUUID } from 'node:crypto'
import { and, desc, eq, type SQL, sql } from 'drizzle-orm'
import type {
  ActionStatus,
  NewAssistantMessage,
  StoredMessage,
  ThreadNotification,
} from '@/chat/types'
import type { FeedbackRating } from '@/core/intent/schema'
import { isoFromMillis, toMillis } from '@/core/time/local-time'
import type { Db, DbExecutor } from '../client'
import { feedback, messages, notifications } from '../schema'

type MessageRow = typeof messages.$inferSelect

interface JoinedMessage {
  message: MessageRow
  rating: FeedbackRating | null
  notificationActivityId: string | null
}

export const INSERTION_ORDER = sql`${messages}.rowid`

export function saveUserMessage(db: Db, userId: string, text: string, at: string): string {
  const id = randomUUID()
  db.insert(messages)
    .values({ id, userId, role: 'user', text, createdAt: new Date(toMillis(at)) })
    .run()
  return id
}

export function saveAssistantMessage(
  db: Db,
  userId: string,
  message: NewAssistantMessage,
  at: string,
): string {
  const id = randomUUID()
  db.insert(messages)
    .values({
      id,
      userId,
      role: 'assistant',
      text: message.text,
      kind: message.kind,
      stripJson: message.strip,
      actionJson: message.action,
      clarificationJson: message.clarification,
      intentJson: message.intent,
      traceJson: message.trace,
      quickRepliesJson: message.quickReplies,
      createdAt: new Date(toMillis(at)),
    })
    .run()
  return id
}

/** The last `limit` messages, oldest first. */
export function recentMessages(db: Db, userId: string, limit: number): StoredMessage[] {
  const newestFirst = selectMessages(db, eq(messages.userId, userId))
    .orderBy(desc(INSERTION_ORDER))
    .limit(limit)
    .all()
  return newestFirst.reverse().map(toStoredMessage)
}

/**
 * The user's own last `limit` messages, oldest first: never the assistant's answers and never a
 * notification (both are assistant messages), so no stored text of ours reaches the LLM.
 */
export function recentUserMessages(db: Db, userId: string, limit: number): string[] {
  const newestFirst = db
    .select({ text: messages.text })
    .from(messages)
    .where(and(eq(messages.userId, userId), eq(messages.role, 'user')))
    .orderBy(desc(INSERTION_ORDER))
    .limit(limit)
    .all()
  return newestFirst.reverse().map((message) => message.text)
}

/** The assistant's latest message, if the conversation has one. */
export function lastAssistantMessage(db: Db, userId: string): StoredMessage | null {
  const row = selectMessages(db, and(eq(messages.userId, userId), eq(messages.role, 'assistant')))
    .orderBy(desc(INSERTION_ORDER))
    .get()
  return row === undefined ? null : toStoredMessage(row)
}

export function getMessage(db: Db, userId: string, messageId: string): StoredMessage | null {
  const row = selectMessages(db, and(eq(messages.id, messageId), eq(messages.userId, userId))).get()
  return row === undefined ? null : toStoredMessage(row)
}

/** Records the user's Yes/No on a message's pending action. */
export function markActionStatus(db: DbExecutor, messageId: string, status: ActionStatus): void {
  const row = db.select().from(messages).where(eq(messages.id, messageId)).get()
  if (row?.actionJson == null) throw new Error(`Message ${messageId} has no action`)
  db.update(messages)
    .set({ actionJson: { ...row.actionJson, status } })
    .where(eq(messages.id, messageId))
    .run()
}

/** Messages with what a notification message needs: its rating and its activity. */
function selectMessages(db: Db, where: SQL | undefined) {
  return db
    .select({
      message: messages,
      rating: feedback.rating,
      notificationActivityId: notifications.activityId,
    })
    .from(messages)
    .leftJoin(notifications, eq(notifications.id, messages.notificationId))
    .leftJoin(feedback, eq(feedback.notificationId, messages.notificationId))
    .where(where)
}

function toStoredMessage({
  message,
  rating,
  notificationActivityId,
}: JoinedMessage): StoredMessage {
  return {
    id: message.id,
    role: message.role,
    text: message.text,
    kind: message.kind ?? null,
    strip: message.stripJson ?? [],
    action: message.actionJson ?? null,
    clarification: message.clarificationJson ?? null,
    quickReplies: message.quickRepliesJson ?? [],
    trace: message.traceJson ?? null,
    createdAt: isoFromMillis(message.createdAt.getTime()),
    notification: threadNotification(message, rating, notificationActivityId),
  }
}

function threadNotification(
  message: MessageRow,
  rating: FeedbackRating | null,
  activityId: string | null,
): ThreadNotification | null {
  if (message.kind !== 'notification') return null
  return {
    notificationId: message.notificationId,
    activityId,
    title: message.title ?? '',
    rating,
  }
}
