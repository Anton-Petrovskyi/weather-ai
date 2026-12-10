// Drizzle SQLite schema. Run `bun run db:generate` after changing it to write a migration.
// Conventions: text ids (readable, e.g. 'user-sam'); snake_case SQL columns;
// timestamps are INTEGER milliseconds since epoch (mode 'timestamp_ms' -> JS Date);
// JSON payloads are TEXT columns holding JSON (mode 'json').
import { sql } from 'drizzle-orm'
import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

type ThresholdsJson = {
  maxRainProb?: number
  minTempC?: number
  maxWindMph?: number
  needsDaylight?: boolean
}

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
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
  regionId: text('region_id').notNull(),
  postcode: text('postcode'),
})

export const activities = sqliteTable('activities', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  scorer: text('scorer', { enum: ['umbrella', 'route', 'best_window', 'generic'] }).notNull(),
  defaultThresholds: text('default_thresholds', { mode: 'json' }).$type<ThresholdsJson>().notNull(),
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
    overrides: text('overrides', { mode: 'json' }).$type<ThresholdsJson>().notNull(),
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
  intentJson: text('intent_json', { mode: 'json' }),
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
  /** e.g. 'useful' | 'not_useful' | 'wrong'; free text for now. */
  rating: text('rating').notNull(),
  note: text('note'),
  createdAt: createdAt(),
})
