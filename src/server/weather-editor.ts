// Weather editor server functions for the demo user: the week view of one region, saving /
// deleting a custom weather event, and the read-only "Effect on your routines" preview of an
// unsaved event. Saving and deleting run a tick, so the assistant reacts at once; both return
// the fresh DemoState. Input schemas sit inside .validator() so the client
// build drops them (and zod); the editor's own rules (bounds, quarter hours, 15 min to 7 days,
// at most 50) are checked in src/engine.
// Thin handlers: the logic lives in src/engine/weather-week.ts, weather-events.ts and
// weather-effect.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { DEMO_USER_ID } from '@/db/seed'
import { previewWeatherEffect as previewEffect } from '@/engine/weather-effect'
import { deleteCustomWeatherAndTick, saveCustomWeatherAndTick } from '@/engine/weather-events'
import { loadWeatherWeek } from '@/engine/weather-week'
import type { DemoState } from '@/lib/proactive-types'
import type { WeatherEffectPreview, WeatherWeekView } from '@/lib/weather-editor-types'
import { REGION_IDS } from '@/providers/weather/regions'
import { getProactiveDeps } from './deps'

export const getWeatherWeek = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      regionId: z.enum(REGION_IDS),
      weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
  )
  .handler(async ({ data }): Promise<WeatherWeekView> => {
    const { demo, places } = getProactiveDeps()
    return loadWeatherWeek({ demo, places }, DEMO_USER_ID, data)
  })

export const saveWeatherEvent = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1).optional(),
      regionId: z.enum(REGION_IDS),
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      set: z.strictObject({
        rainProb: z.number().optional(),
        rainMm: z.number().optional(),
        tempC: z.number().optional(),
        windMph: z.number().optional(),
        gustMph: z.number().optional(),
      }),
    }),
  )
  .handler(
    async ({ data }): Promise<DemoState> => saveCustomWeatherAndTick(getProactiveDeps().demo, data),
  )

export const deleteWeatherEvent = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(
    async ({ data }): Promise<DemoState> =>
      deleteCustomWeatherAndTick(getProactiveDeps().demo, data.id),
  )

/** Never writes; an invalid draft gets the same message Save would give, as `problem`. */
export const previewWeatherEffect = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1).optional(),
      regionId: z.enum(REGION_IDS),
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      set: z.strictObject({
        rainProb: z.number().optional(),
        rainMm: z.number().optional(),
        tempC: z.number().optional(),
        windMph: z.number().optional(),
        gustMph: z.number().optional(),
      }),
      locked: z.boolean().optional(),
    }),
  )
  .handler(
    async ({ data }): Promise<WeatherEffectPreview> =>
      previewEffect(getProactiveDeps().demo, DEMO_USER_ID, data),
  )
