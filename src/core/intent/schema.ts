// The Intent schema: the ONLY thing the LLM produces. It turns free text into this shape;
// code then resolves places/times and decides the weather outcome.
// The activity enum is built per user, from built-in plus their custom activity ids.
import { z } from 'zod'
import { THRESHOLD_BOUNDS } from '../activities/thresholds'

export const INTENT_KINDS = [
  'activity_check',
  'forecast',
  'add_routine',
  'add_activity',
  'feedback',
  'unknown',
] as const

export type IntentKind = (typeof INTENT_KINDS)[number]

function boundedNumber(bounds: { min: number; max: number }) {
  return z.number().min(bounds.min).max(bounds.max).optional()
}

/**
 * Thresholds for an ad-hoc ("other") activity. Bounded by THRESHOLD_BOUNDS, the same bounds
 * stored thresholds are clamped to, so the LLM cannot produce nonsense.
 */
export const CustomConditionsSchema = z.object({
  maxRainProb: boundedNumber(THRESHOLD_BOUNDS.maxRainProb),
  minTempC: boundedNumber(THRESHOLD_BOUNDS.minTempC),
  maxWindMph: boundedNumber(THRESHOLD_BOUNDS.maxWindMph),
  needsDaylight: z.boolean().optional(),
})

export type CustomConditions = z.infer<typeof CustomConditionsSchema>

export function buildIntentSchema(allowedActivityIds: readonly [string, ...string[]]) {
  return z
    .object({
      kind: z.enum(INTENT_KINDS),
      activity: z.enum([...allowedActivityIds, 'other']).nullable(),
      /** Free text ("home", "Brighton", "SW4"); resolved to a place by code, never by the LLM. */
      placeRef: z.string().nullable(),
      /** Free text ("tomorrow", "Saturday", "at 6"); resolved by core/time. */
      timeRef: z.string().nullable(),
      /** Only meaningful when activity === 'other'. */
      customConditions: CustomConditionsSchema.optional(),
    })
    .refine((intent) => intent.customConditions === undefined || intent.activity === 'other', {
      message: "customConditions is only allowed when activity is 'other'",
      path: ['customConditions'],
    })
}

export interface Intent {
  kind: IntentKind
  activity: string | null
  placeRef: string | null
  timeRef: string | null
  customConditions?: CustomConditions | undefined
}

// Compile-time check that the built schema produces the Intent shape.
type _BuiltIntent = z.infer<ReturnType<typeof buildIntentSchema>>
const _intentShapeCheck = (i: _BuiltIntent): Intent => i
void _intentShapeCheck
