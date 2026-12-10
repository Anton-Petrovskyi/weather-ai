// Zod schemas for forecast data. They validate provider output and are typed against the
// pure types in src/core/weather/types.ts, so core never imports from providers.
import { z } from 'zod'
import type { Forecast, ForecastDay, ForecastHour } from '@/core/weather/types'

/** The tower API's shape: 48 hourly points and 7 daily points per forecast. */
export const FORECAST_HOUR_COUNT = 48
export const FORECAST_DAY_COUNT = 7

const IsoWithOffsetSchema = z.iso.datetime({ offset: true })

export const ForecastHourSchema = z.object({
  time: IsoWithOffsetSchema,
  tempC: z.number(),
  rainProb: z.number().min(0).max(1),
  rainMm: z.number().min(0),
  windMph: z.number().min(0),
  gustMph: z.number().min(0),
  isDaylight: z.boolean(),
}) satisfies z.ZodType<ForecastHour>

export const ForecastDaySchema = z.object({
  date: z.iso.date(),
  minTempC: z.number(),
  maxTempC: z.number(),
  rainProb: z.number().min(0).max(1),
  rainMm: z.number().min(0),
  maxWindMph: z.number().min(0),
  maxGustMph: z.number().min(0),
  sunrise: IsoWithOffsetSchema,
  sunset: IsoWithOffsetSchema,
}) satisfies z.ZodType<ForecastDay>

export const ForecastSchema = z.object({
  regionId: z.string().min(1),
  issuedAt: IsoWithOffsetSchema,
  hours: z.array(ForecastHourSchema).length(FORECAST_HOUR_COUNT),
  days: z.array(ForecastDaySchema).length(FORECAST_DAY_COUNT),
}) satisfies z.ZodType<Forecast>

export type { Forecast, ForecastDay, ForecastHour }
