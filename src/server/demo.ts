// Demo controls: read/advance the simulated clock and pick a weather scenario.
// getSimTime is live (the header shows "now" so answers make sense); advancing the clock and
// picking a scenario are placeholders until Phase 3. Input schemas sit inside .validator() so
// the client build drops them (and zod) with the server-only code.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { toIsoString } from '@/core/time/local-time'
import { getChatDeps } from './deps'

const MINUTES_PER_DAY = 1440

export const getSimTime = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{ now: string }> => {
    return { now: toIsoString(getChatDeps().clock.now()) }
  },
)

export const advanceClock = createServerFn({ method: 'POST' })
  .validator(z.object({ minutes: z.number().int().min(1).max(MINUTES_PER_DAY) }))
  .handler(async ({ data }): Promise<{ advancedMinutes: number }> => {
    return { advancedMinutes: data.minutes }
  })

export const setScenario = createServerFn({ method: 'POST' })
  .validator(z.object({ scenarioId: z.string().min(1) }))
  .handler(async ({ data }): Promise<{ scenarioId: string }> => {
    return { scenarioId: data.scenarioId }
  })
