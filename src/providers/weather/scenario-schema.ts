// Demo weather scenarios (scenarios/*.json): overlays applied on top of the seeded mock baseline.
// `versions` lets a scenario change its forecast by issue time (e.g. the flip-flop case).
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { ForecastHourSchema } from './forecast-schema'

/** ISO local datetime ("2026-12-15T07:00") or an offset from the sim start ("+1d07:00"). */
const TimeRefSchema = z.string().min(1)

export const OverlaySchema = z.object({
  from: TimeRefSchema,
  to: TimeRefSchema,
  set: ForecastHourSchema.omit({ time: true }).partial(),
})

export const ScenarioVersionSchema = z.object({
  issuedAt: TimeRefSchema,
  overlays: z.array(OverlaySchema),
})

export const ScenarioSchema = z.object({
  id: z.string().min(1),
  description: z.string(),
  regionId: z.string().min(1),
  overlays: z.array(OverlaySchema),
  versions: z.array(ScenarioVersionSchema).optional(),
})

export type Overlay = z.infer<typeof OverlaySchema>
export type Scenario = z.infer<typeof ScenarioSchema>

export function loadScenario(path: string): Scenario {
  return ScenarioSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}
