// Drizzle SQLite schema. Run `bun run db:generate` after changing it to write a migration.
// Conventions: text ids (readable, e.g. 'user-sam'); snake_case SQL columns;
// timestamps are INTEGER milliseconds since epoch (mode 'timestamp_ms' -> JS Date);
// JSON payloads are TEXT columns holding JSON (mode 'json').
import { sql } from 'drizzle-orm'
import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { ChatTrace, PendingAction, PendingClarification, ReplyKind } from '@/chat/types'
import type { ThresholdOverrides } from '@/core/activities/thresholds'
import type { StripHour } from '@/core/answer/hourly-strip'
import type { FeedbackRating, Intent } from '@/core/intent/schema'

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
  },
  (t) => [primaryKey({ columns: [t.userId, t.activityId] })],
)

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  routineId: text('routine_id').references(() => routines.id, { onDelete: 'set null' }),
  /** Local date of the routine occurrence, YYYY-MM-DD. */
  occurrenceDate: text('occurrence_date').notNull(),
  kind: text('kind', { enum: ['warn', 'update', 'all_clear'] }).notNull(),
  /** See src/core/notify/dedup-key.ts. UNIQUE makes sends idempotent. */
  dedupKey: text('dedup_key').notNull().unique(),
  status: text('status', { enum: ['pending', 'delivered'] })
    .notNull()
    .default('pending'),
  body: text('body').notNull(),
  createdAt: createdAt(),
  deliveredAt: integer('delivered_at', { mode: 'timestamp_ms' }),
})

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['user', 'assistant'] }).notNull(),
  text: text('text').notNull(),
  /** Assistant replies only: which kind of card the UI shows. */
  kind: text('kind').$type<ReplyKind>(),
  intentJson: text('intent_json', { mode: 'json' }).$type<Intent>(),
  stripJson: text('strip_json', { mode: 'json' }).$type<StripHour[]>(),
  /** A confirm/offer card's pending action and whether the user said Yes or No. */
  actionJson: text('action_json', { mode: 'json' }).$type<PendingAction>(),
  /** A question awaiting an answer: the waiting intent and the candidates offered. */
  clarificationJson: text('clarification_json', { mode: 'json' }).$type<PendingClarification>(),
  traceJson: text('trace_json', { mode: 'json' }).$type<ChatTrace>(),
  createdAt: createdAt(),
})

export const feedback = sqliteTable('feedback', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  notificationId: text('notification_id').references(() => notifications.id, {
    onDelete: 'set null',
  }),
  messageId: text('message_id').references(() => messages.id, { onDelete: 'set null' }),
  /** One of FEEDBACK_RATINGS (core/intent/schema); typed in TS, plain text in SQL. */
  rating: text('rating').$type<FeedbackRating>().notNull(),
  note: text('note'),
  createdAt: createdAt(),
})
