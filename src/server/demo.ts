// Demo controls: read/advance the simulated clock and pick a weather scenario.
// Placeholders for now; they will use the sim clock store, the engine tick and scenarios/*.json.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

export const AdvanceClockInput = z.object({ minutes: z.number().int().min(1).max(1440) })
export const SetScenarioInput = z.object({ scenarioId: z.string().min(1) })

export const getSimTime = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{ now: string | null }> => {
    return { now: null }
  },
)

export const advanceClock = createServerFn({ method: 'POST' })
  .validator(AdvanceClockInput)
  .handler(async ({ data }): Promise<{ advancedMinutes: number }> => {
    return { advancedMinutes: data.minutes }
  })

export const setScenario = createServerFn({ method: 'POST' })
  .validator(SetScenarioInput)
  .handler(async ({ data }): Promise<{ scenarioId: string }> => {
    return { scenarioId: data.scenarioId }
  })
