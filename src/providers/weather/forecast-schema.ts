// Zod schemas for forecast data. They validate provider output and are typed against the
// pure types in src/core/weather/types.ts, so core never imports from providers.
import { z } from 'zod'
import type { Forecast, ForecastHour } from '@/core/weather/types'

export const ForecastHourSchema = z.object({
  time: z.iso.datetime({ offset: true }),
  tempC: z.number(),
  rainProb: z.number().min(0).max(1),
  rainMm: z.number().min(0),
  windMph: z.number().min(0),
  gustMph: z.number().min(0).optional(),
  isDaylight: z.boolean(),
}) satisfies z.ZodType<ForecastHour>

export const ForecastSchema = z.object({
  regionId: z.string().min(1),
  issuedAt: z.iso.datetime({ offset: true }),
  hours: z.array(ForecastHourSchema),
}) satisfies z.ZodType<Forecast>

export type { Forecast, ForecastHour }
