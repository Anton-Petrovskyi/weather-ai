// Drizzle SQLite schema. Run `bun run db:generate` after changing it to write a migration.
// Conventions: text ids (readable, e.g. 'user-sam'); snake_case SQL columns;
// timestamps are INTEGER milliseconds since epoch (mode 'timestamp_ms' -> JS Date);
// JSON payloads are TEXT columns holding JSON (mode 'json').
import { sql } from 'drizzle-orm'
import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { ChatTrace, MessageKind, PendingAction, PendingClarification } from '@/chat/types'
import type { ThresholdOverrides } from '@/core/activities/thresholds'
import type { StripHour } from '@/core/answer/hourly-strip'
import type { FeedbackRating, Intent, Weekday } from '@/core/intent/schema'

const PLACE_KINDS = ['home', 'work', 'saved', 'public'] as const

const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`)

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  homePlaceId: text('home_place_id'),
  tz: text('tz').notNull().default('Europe/London'),
})

export const places = sqliteTable('places', {
  id: text('id').primaryKey(),
  /** null = global place available to everyone. */
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  kind: text('kind', { enum: PLACE_KINDS }).notNull().default('saved'),
  /** JSON string[]: other names for the place ("home", "my place"). */
  aliases: text('aliases', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  /** JSON string[]: what the place is a destination for ("beach"). */
  tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
  regionId: text('region_id').notNull(),
  postcode: text('postcode'),
})

export const activities = sqliteTable('activities', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  scorer: text('scorer', { enum: ['umbrella', 'route', 'best_window', 'generic'] }).notNull(),
  defaultThresholds: text('default_thresholds', { mode: 'json' })
    .$type<ThresholdOverrides>()
    .notNull(),
  builtIn: integer('built_in', { mode: 'boolean' }).notNull().default(false),
  /** null for built-ins; custom activities are per-user rows. */
  ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'cascade' }),
  /**
   * JSON string[]: a custom activity's other words ("football", "footie" for Soccer), which the
   * keyword fallback matches besides its name. Built-ins keep theirs in code.
   */
  keywords: text('keywords', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
})

export const routines = sqliteTable('routines', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  activityId: text('activity_id')
    .notNull()
    .references(() => activities.id),
  /** RFC 5545 RRULE with DTSTART in Europe/London, e.g. weekdays 08:15. */
  rrule: text('rrule').notNull(),
  startPlaceId: text('start_place_id')
    .notNull()
    .references(() => places.id),
  endPlaceId: text('end_place_id').references(() => places.id),
  durationMin: integer('duration_min').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  /** Display name, e.g. "Ride home"; null for routines saved from chat (activity name is used). */
  name: text('name'),
})

export const userActivitySettings = sqliteTable(
  'user_activity_settings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    activityId: text('activity_id')
      .notNull()
      .references(() => activities.id, { onDelete: 'cascade' }),
    overrides: text('overrides', { mode: 'json' }).$type<ThresholdOverrides>().notNull(),
    /** Learned from "Not needed" feedback (core/notify/warn-level.ts); null = default WARN_AT. */
    warnAt: real('warn_at'),
    /** "Not needed" ratings since the warn level last changed. */
    notNeededCount: integer('not_needed_count').notNull().default(0),
    /** Simulated time the warn level last changed (the chat says so when it happens). */
    warnAtChangedAt: integer('warn_at_changed_at', { mode: 'timestamp_ms' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.activityId] })],
)

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  routineId: text('routine_id').references(() => routines.id, { onDelete: 'set null' }),
  activityId: text('activity_id').references(() => activities.id),
  /** Local date of the routine occurrence, YYYY-MM-DD. */
  occurrenceDate: text('occurrence_date').notNull(),
  kind: text('kind', { enum: ['warn', 'update', 'all_clear'] }).notNull(),
  /** See src/core/notify/dedup-key.ts. UNIQUE makes sends idempotent. */
  dedupKey: text('dedup_key').notNull().unique(),
  status: text('status', { enum: ['pending', 'delivered'] })
    .notNull()
    .default('pending'),
  title: text('title').notNull().default(''),
  body: text('body').notNull(),
  /** The rain risk (0–1) the notification was based on: shouldNotify's history needs it. */
  risk: real('risk').notNull().default(0),
  /** rainStartsAt (ISO) the notification mentioned, if any. */
  rainStartsAt: text('rain_starts_at'),
  /** Simulated time it was created (the engine always sets it from the Clock). */
  createdAt: createdAt(),
  deliveredAt: integer('delivered_at', { mode: 'timestamp_ms' }),
})

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['user', 'assistant'] }).notNull(),
  /** The message; for a notification, its body. */
  text: text('text').notNull(),
  /** Assistant messages only: which kind of card the UI shows ('notification' for an alert). */
  kind: text('kind').$type<MessageKind>(),
  /**
   * A delivered notification in the thread. Set null when the notification is deleted (with its
   * routine): the message keeps its own title and text, so the thread still shows it.
   */
  notificationId: text('notification_id').references(() => notifications.id, {
    onDelete: 'set null',
  }),
  /** A notification message's title. */
  title: text('title'),
  intentJson: text('intent_json', { mode: 'json' }).$type<Intent>(),
  stripJson: text('strip_json', { mode: 'json' }).$type<StripHour[]>(),
  /** A confirm/offer card's pending action and whether the user said Yes or No. */
  actionJson: text('action_json', { mode: 'json' }).$type<PendingAction>(),
  /** A question awaiting an answer: the waiting intent and the candidates offered. */
  clarificationJson: text('clarification_json', { mode: 'json' }).$type<PendingClarification>(),
  traceJson: text('trace_json', { mode: 'json' }).$type<ChatTrace>(),
  /** Chips under a reply that send their text as the user's next message ("Move my soccer…"). */
  quickRepliesJson: text('quick_replies_json', { mode: 'json' }).$type<string[]>(),
  /** Simulated time (the chat sets it from the Clock). The thread is ordered by rowid. */
  createdAt: createdAt(),
})

export const feedback = sqliteTable('feedback', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** UNIQUE: one rating per notification; rating again replaces it. */
  notificationId: text('notification_id')
    .unique()
    .references(() => notifications.id, { onDelete: 'set null' }),
  messageId: text('message_id').references(() => messages.id, { onDelete: 'set null' }),
  /** One of FEEDBACK_RATINGS (core/intent/schema); typed in TS, plain text in SQL. */
  rating: text('rating').$type<FeedbackRating>().notNull(),
  note: text('note'),
  createdAt: createdAt(),
})

/**
 * Activity questions the user asked ("can I cycle home at 5?"): what, where (place ids, never
 * coordinates) and the local time it was about. The routine offer (core/routines/
 * suggest-routine.ts) reads them to spot a question asked on several days.
 */
export const activityQuestions = sqliteTable('activity_questions', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** The activity id, or "other:<the user's words>" for an unsaved activity. */
  activityKey: text('activity_key').notNull(),
  startPlaceId: text('start_place_id').references(() => places.id, { onDelete: 'set null' }),
  endPlaceId: text('end_place_id').references(() => places.id, { onDelete: 'set null' }),
  /** Local "HH:mm" the question was about, on a quarter hour. */
  targetTime: text('target_time').notNull(),
  /** One of WEEKDAYS (core/intent/schema). */
  weekday: text('weekday').$type<Weekday>().notNull(),
  /** Local date the question was about, YYYY-MM-DD. */
  localDate: text('local_date').notNull(),
  /** A routine offer was shown with the answer (at most one per activity per day). */
  offered: integer('offered', { mode: 'boolean' }).notNull().default(false),
  /** Simulated time it was asked. */
  askedAt: integer('asked_at', { mode: 'timestamp_ms' }).notNull(),
})

/** "Not now" (a snooze until `until`) or "Don't ask about cycling" (never) on a routine offer. */
export const routineOfferDismissals = sqliteTable(
  'routine_offer_dismissals',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    activityKey: text('activity_key').notNull(),
    kind: text('kind', { enum: ['snooze', 'never'] }).notNull(),
    /** A snooze's end (simulated time); null for never. */
    until: integer('until', { mode: 'timestamp_ms' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.activityKey] })],
)
