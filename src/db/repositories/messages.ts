// Chat messages: saving both sides of the conversation and reading it back. An assistant
// message carries its reply payload (kind, hourly strip, pending action, clarification, trace)
// so a reload restores the cards. Order is insertion order (SQLite rowid), never timestamps.
import { randomUUID } from 'node:crypto'
import { and, desc, eq, sql } from 'drizzle-orm'
import type { ActionStatus, NewAssistantMessage, StoredMessage } from '@/chat/types'
import type { Db, DbExecutor } from '../client'
import { messages } from '../schema'

type MessageRow = typeof messages.$inferSelect

const INSERTION_ORDER = sql`rowid`

export function saveUserMessage(db: Db, userId: string, text: string): string {
  const id = randomUUID()
  db.insert(messages).values({ id, userId, role: 'user', text }).run()
  return id
}

export function saveAssistantMessage(db: Db, userId: string, message: NewAssistantMessage): string {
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
    })
    .run()
  return id
}

/** The last `limit` messages, oldest first. */
export function recentMessages(db: Db, userId: string, limit: number): StoredMessage[] {
  const newestFirst = db
    .select()
    .from(messages)
    .where(eq(messages.userId, userId))
    .orderBy(desc(INSERTION_ORDER))
    .limit(limit)
    .all()
  return newestFirst.reverse().map(toStoredMessage)
}

/** The user's own last `limit` messages, oldest first: never the assistant's answers. */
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
  const row = db
    .select()
    .from(messages)
    .where(and(eq(messages.userId, userId), eq(messages.role, 'assistant')))
    .orderBy(desc(INSERTION_ORDER))
    .get()
  return row === undefined ? null : toStoredMessage(row)
}

export function getMessage(db: Db, userId: string, messageId: string): StoredMessage | null {
  const row = db
    .select()
    .from(messages)
    .where(and(eq(messages.id, messageId), eq(messages.userId, userId)))
    .get()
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

function toStoredMessage(row: MessageRow): StoredMessage {
  return {
    id: row.id,
    role: row.role,
    text: row.text,
    kind: row.kind ?? null,
    strip: row.stripJson ?? [],
    action: row.actionJson ?? null,
    clarification: row.clarificationJson ?? null,
    trace: row.traceJson ?? null,
  }
}
