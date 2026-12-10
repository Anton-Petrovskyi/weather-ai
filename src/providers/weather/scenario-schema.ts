// Demo weather scenarios (scenarios/*.json): overlays applied on top of the seeded mock baseline.
// Times are local London wall-clock times like "2027-06-15T17:00". `versions` lets a scenario
// change its forecast by issue time (e.g. the flip-flop case). File loading is in scenario-loader.ts.
import { z } from 'zod'
import { parseLocalDateTime } from '@/core/time/local-time'
import { ForecastHourSchema } from './forecast-schema'
import { REGION_IDS } from './regions'

/** A scenario time: London wall-clock time without offset, e.g. "2027-06-15T17:00". */
const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

function isValidLocalDateTime(text: string): boolean {
  return LOCAL_DATE_TIME_PATTERN.test(text) && parseLocalDateTime(text).isValid
}

const LocalDateTimeSchema = z
  .string()
  .refine(isValidLocalDateTime, 'Expected a local London time like "2027-06-15T17:00"')

/** Overrides any hour fields (except time) for hours starting in [from, to). */
export const OverlaySchema = z
  .strictObject({
    from: LocalDateTimeSchema,
    to: LocalDateTimeSchema,
    set: ForecastHourSchema.omit({ time: true }).partial().strict(),
  })
  .refine((overlay) => parseLocalDateTime(overlay.from) < parseLocalDateTime(overlay.to), {
    message: '`to` must be after `from`',
  })

/** A forecast re-issue: from `issuedAt` on, these overlays apply on top of the base ones. */
export const ScenarioVersionSchema = z.strictObject({
  issuedAt: LocalDateTimeSchema,
  overlays: z.array(OverlaySchema),
})

export const ScenarioSchema = z.strictObject({
  id: z.string().min(1),
  description: z.string(),
  regionId: z.enum(REGION_IDS),
  overlays: z.array(OverlaySchema),
  versions: z.array(ScenarioVersionSchema).optional(),
})

export type Overlay = z.infer<typeof OverlaySchema>
export type ScenarioVersion = z.infer<typeof ScenarioVersionSchema>
export type Scenario = z.infer<typeof ScenarioSchema>
