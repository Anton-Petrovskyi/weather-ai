// The Intent schema: the ONLY thing the LLM produces. It turns free text into this shape;
// code then resolves places/times and decides the weather outcome.
// Closed enums for everything that drives code; free text only for placeRef/timeRef/activityText.
// Gemini accepts a subset of JSON Schema, so: every optional field is `nullable` (always present),
// no unions or refinements. Cross-field rules are applied by code after parsing (normalize.ts).
import { z } from 'zod'
import { THRESHOLD_BOUNDS } from '../activities/thresholds'
import { MAX_PLACE_NAME_LENGTH } from '../places/new-place'

export const INTENT_KINDS = [
  'activity_check',
  'forecast',
  'save_routine',
  'save_preference',
  'save_place',
  'change_routine',
  'feedback',
  'unsupported',
] as const
export type IntentKind = (typeof INTENT_KINDS)[number]

/** Closed set of preference statements; code maps each to a threshold override. */
export const PREFERENCES = [
  'drizzle_ok',
  'light_rain_ok',
  'rain_averse',
  'cold_ok',
  'wind_ok',
] as const
export type Preference = (typeof PREFERENCES)[number]

export const FEEDBACK_RATINGS = ['useful', 'not_needed'] as const
export type FeedbackRating = (typeof FEEDBACK_RATINGS)[number]

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

/** The activity id the LLM may pick when none of the allowed ids fit. */
export const OTHER_ACTIVITY = 'other'

/** Allowed activity ids for one request: built-ins + this user's custom ones (never empty). */
export type AllowedActivityIds = readonly [string, ...string[]]

function boundedNumber(bounds: { min: number; max: number }) {
  return z.number().min(bounds.min).max(bounds.max).nullable()
}

function boundedInteger(bounds: { min: number; max: number }) {
  return z.number().int().min(bounds.min).max(bounds.max).nullable()
}

/** Thresholds for an ad-hoc ("other") activity, bounded like stored thresholds. */
export const CustomConditionsSchema = z.object({
  maxRainProb: boundedNumber(THRESHOLD_BOUNDS.maxRainProb),
  minTempC: boundedNumber(THRESHOLD_BOUNDS.minTempC),
  maxWindMph: boundedNumber(THRESHOLD_BOUNDS.maxWindMph),
  needsDaylight: z.boolean().nullable(),
})
export type CustomConditions = z.infer<typeof CustomConditionsSchema>

/** Local wall-clock time, 24h "HH:mm". */
export const CLOCK_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** A routine as the user described it; place labels are resolved by code. */
export const RoutineDraftSchema = z.object({
  fromPlace: z.string().min(1),
  toPlace: z.string().min(1).nullable(),
  days: z.array(z.enum(WEEKDAYS)).min(1),
  /** Local departure time, 24h "HH:mm". */
  time: z.string().regex(CLOCK_TIME_PATTERN),
  durationMin: z.number().int().min(5).max(240).nullable(),
})
export type RoutineDraft = z.infer<typeof RoutineDraftSchema>

/** What the user wants done to one of their routines; code picks which routine. */
export const ROUTINE_CHANGE_ACTIONS = ['stop', 'pause', 'resume', 'update'] as const
export type RoutineChangeAction = (typeof ROUTINE_CHANGE_ACTIONS)[number]

/** How far "1 hour earlier" may move a routine, and how long one may last, in minutes. */
export const ROUTINE_CHANGE_BOUNDS = {
  shiftMinutes: { min: -180, max: 180 },
  durationMin: { min: 15, max: 240 },
} as const

/**
 * "I cycle 1h earlier now", "only on Tuesdays and Fridays at 18:00", "no more soccer on
 * Fridays", "my swim takes 1 hour now". Every field but `action` is null unless said.
 */
export const RoutineChangeSchema = z.object({
  action: z.enum(ROUTINE_CHANGE_ACTIONS),
  /** "only on …": REPLACES the routine's days. */
  days: z.array(z.enum(WEEKDAYS)).nullable(),
  /** "no more … on Fridays": days to take out. */
  removeDays: z.array(z.enum(WEEKDAYS)).nullable(),
  /** A new departure time, 24h "HH:mm". */
  time: z.string().regex(CLOCK_TIME_PATTERN).nullable(),
  /** Negative = earlier. */
  shiftMinutes: boundedInteger(ROUTINE_CHANGE_BOUNDS.shiftMinutes),
  durationMin: boundedInteger(ROUTINE_CHANGE_BOUNDS.durationMin),
})
export type RoutineChange = z.infer<typeof RoutineChangeSchema>

/**
 * A place the user named by postcode ("my gym is at SE1"). The postcode is free text: code
 * normalises it and only accepts codes in the local postcode map.
 */
export const PlaceDraftSchema = z.object({
  name: z.string().min(1).max(MAX_PLACE_NAME_LENGTH),
  postcode: z.string().min(1),
})
export type PlaceDraft = z.infer<typeof PlaceDraftSchema>

export function buildIntentSchema(allowedActivityIds: AllowedActivityIds) {
  return z.object({
    kind: z.enum(INTENT_KINDS),
    activity: z.enum([...allowedActivityIds, OTHER_ACTIVITY]).nullable(),
    /** The user's own words for the activity ("paddleboarding"); used to name custom ones. */
    activityText: z.string().nullable(),
    /** Free text ("home", "Brighton", "SW4"); resolved to a place by code, never by the LLM. */
    placeRef: z.string().nullable(),
    /** Free text ("tomorrow", "Saturday", "at 6"); resolved by core/time. */
    timeRef: z.string().nullable(),
    /** Only used when activity is "other". */
    customConditions: CustomConditionsSchema.nullable(),
    /**
     * Only used when kind is "activity_check": find the best time window ("when's best?",
     * "what time should I pick?") instead of judging the time in timeRef.
     */
    bestTime: z.boolean().nullable(),
    /** Only used when kind is "save_routine". */
    routine: RoutineDraftSchema.nullable(),
    /** Only used when kind is "save_place". */
    place: PlaceDraftSchema.nullable(),
    /** Only used when kind is "change_routine"; `activity` names the routine's activity. */
    routineChange: RoutineChangeSchema.nullable(),
    /** Only used when kind is "save_preference". */
    preference: z.enum(PREFERENCES).nullable(),
    /** Only used when kind is "feedback". */
    feedback: z.enum(FEEDBACK_RATINGS).nullable(),
    needsClarification: z.boolean(),
    clarificationQuestion: z.string().nullable(),
  })
}

export type IntentSchema = ReturnType<typeof buildIntentSchema>
export type Intent = z.infer<IntentSchema>
