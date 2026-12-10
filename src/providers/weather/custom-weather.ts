// Custom weather events from the weather editor, as stored in the demo state (Zod schema wrapping
// the shared check in lib/custom-weather.ts) and as runtime scenarios: one per region, plain
// overlays without versions, so they apply whatever the forecast's issue time. demoScenarios
// puts them last, so they win over the baseline and the file scenarios.
import { z } from 'zod'
import { type CustomWeatherEvent, cleanFields, customWeatherProblem } from '@/lib/custom-weather'
import { REGION_IDS } from './regions'
import type { Scenario } from './scenario-schema'

const CUSTOM_SCENARIO_PREFIX = 'custom-weather-'

const CustomWeatherFieldsSchema = z.strictObject({
  rainProb: z.number().optional(),
  rainMm: z.number().optional(),
  tempC: z.number().optional(),
  windMph: z.number().optional(),
  gustMph: z.number().optional(),
})

export const CustomWeatherEventSchema = z
  .strictObject({
    id: z.string().min(1),
    regionId: z.enum(REGION_IDS),
    from: z.string(),
    to: z.string(),
    set: CustomWeatherFieldsSchema,
  })
  .superRefine((event, context) => {
    const problem = customWeatherProblem(event)
    if (problem !== null) context.addIssue({ code: 'custom', message: problem })
  })

/** An event as stored: like CustomWeatherEvent, with the region id checked. */
export type StoredCustomWeatherEvent = z.infer<typeof CustomWeatherEventSchema>

/** The events of one region, in the order they were added (later ones win where they overlap). */
export function customEventsIn<Event extends CustomWeatherEvent>(
  events: readonly Event[],
  regionId: string,
): Event[] {
  return events.filter((event) => event.regionId === regionId)
}

/** One scenario per region that has events. */
export function customWeatherScenarios(events: readonly StoredCustomWeatherEvent[]): Scenario[] {
  return REGION_IDS.flatMap((regionId) => {
    const regionEvents = customEventsIn(events, regionId)
    if (regionEvents.length === 0) return []
    return [
      {
        id: `${CUSTOM_SCENARIO_PREFIX}${regionId}`,
        description: 'Custom weather drawn in the weather editor.',
        regionId,
        overlays: regionEvents.map(({ from, to, set }) => ({ from, to, set })),
      },
    ]
  })
}

export function isCustomWeatherScenario(scenarioId: string): boolean {
  return scenarioId.startsWith(CUSTOM_SCENARIO_PREFIX)
}

/**
 * A plain (version-less) file scenario as editable custom events, one per overlay, with stable
 * ids ("cw-fri-morning-showers-1"): how reset fills the calendar with default weather.
 */
export function scenarioAsCustomEvents(scenario: Scenario): StoredCustomWeatherEvent[] {
  return scenario.overlays.map(({ from, to, set }, index) => ({
    id: `cw-${scenario.id}-${index + 1}`,
    regionId: scenario.regionId,
    from,
    to,
    set: cleanFields(set),
  }))
}
