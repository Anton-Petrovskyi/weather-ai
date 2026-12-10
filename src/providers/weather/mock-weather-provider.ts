// Deterministic mock weather: a seeded baseline per region/hour (same seed -> same forecast)
// with scenario overlays on top. The pipeline is pure: nearest region -> baseline hours for the
// whole 7-day window -> scenario overlays -> daily aggregates -> ForecastSchema. No network, ever.
import type { DateTime } from 'luxon'
import { startOfHour, startOfLocalDay } from '@/core/time/local-time'
import type { Forecast } from '@/core/weather/types'
import { aggregateDays } from './aggregate-days'
import { baselineHours } from './baseline'
import { FORECAST_DAY_COUNT, FORECAST_HOUR_COUNT, ForecastSchema } from './forecast-schema'
import { activeOverlays, applyOverlays, forecastIssuedAt } from './overlays'
import { nearestRegion } from './regions'
import type { Scenario } from './scenario-schema'
import type { ForecastRequest, WeatherProvider } from './weather-provider'

export interface MockWeatherOptions {
  seed: number
  scenarios?: Scenario[]
}

/** Local midnights of the forecast's days, starting with asOf's date. */
function forecastDays(asOf: DateTime): DateTime[] {
  const firstDay = startOfLocalDay(asOf)
  return Array.from({ length: FORECAST_DAY_COUNT }, (_, index) => firstDay.plus({ days: index }))
}

/** Pure forecast generation, shared by the provider and tests. */
export function generateMockForecast(
  seed: number,
  scenarios: readonly Scenario[],
  request: ForecastRequest,
): Forecast {
  const region = nearestRegion(request.lat, request.lon)
  const days = forecastDays(request.asOf)
  const windowStart = startOfLocalDay(request.asOf)
  const windowEnd = windowStart.plus({ days: FORECAST_DAY_COUNT })
  const overlays = activeOverlays(scenarios, region.id, request.asOf)
  const allHours = applyOverlays(baselineHours(seed, region, windowStart, windowEnd), overlays)
  const firstHourIndex = startOfHour(request.asOf).diff(windowStart, 'hours').hours
  return ForecastSchema.parse({
    regionId: region.id,
    issuedAt: forecastIssuedAt(scenarios, region.id, request.asOf),
    hours: allHours.slice(firstHourIndex, firstHourIndex + FORECAST_HOUR_COUNT),
    days: aggregateDays(allHours, region, days),
  })
}

export class MockWeatherProvider implements WeatherProvider {
  readonly seed: number
  private scenarios: Scenario[]

  constructor({ seed, scenarios = [] }: MockWeatherOptions) {
    this.seed = seed
    this.scenarios = scenarios
  }

  /** Swap the active scenarios (the demo panel switches them at runtime). */
  setScenarios(scenarios: Scenario[]): void {
    this.scenarios = scenarios
  }

  async getForecast(request: ForecastRequest): Promise<Forecast> {
    return generateMockForecast(this.seed, this.scenarios, request)
  }
}
