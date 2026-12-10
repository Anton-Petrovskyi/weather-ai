// The Intent schema: the ONLY thing the LLM produces. It turns free text into this shape;
// code then resolves places/times and decides the weather outcome.
// Closed enums for everything that drives code; free text only for placeRef/timeRef/activityText.
// Gemini accepts a subset of JSON Schema, so: every optional field is `nullable` (always present),
// no unions or refinements. Cross-field rules are applied by code after parsing (normalize.ts).
import { z } from 'zod'
import { THRESHOLD_BOUNDS } from '../activities/thresholds'

export const INTENT_KINDS = [
  'activity_check',
  'forecast',
  'save_routine',
  'save_preference',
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

/** Thresholds for an ad-hoc ("other") activity, bounded like stored thresholds. */
export const CustomConditionsSchema = z.object({
  maxRainProb: boundedNumber(THRESHOLD_BOUNDS.maxRainProb),
  minTempC: boundedNumber(THRESHOLD_BOUNDS.minTempC),
  maxWindMph: boundedNumber(THRESHOLD_BOUNDS.maxWindMph),
  needsDaylight: z.boolean().nullable(),
})
export type CustomConditions = z.infer<typeof CustomConditionsSchema>

/** A routine as the user described it; place labels are resolved by code. */
export const RoutineDraftSchema = z.object({
  fromPlace: z.string().min(1),
  toPlace: z.string().min(1).nullable(),
  days: z.array(z.enum(WEEKDAYS)).min(1),
  /** Local departure time, 24h "HH:mm". */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  durationMin: z.number().int().min(5).max(240).nullable(),
})
export type RoutineDraft = z.infer<typeof RoutineDraftSchema>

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
    /** Only used when kind is "save_routine". */
    routine: RoutineDraftSchema.nullable(),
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
