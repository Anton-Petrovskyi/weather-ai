// Deterministic mock weather: a seeded baseline per region/hour (same seed -> same forecast)
// with optional scenario overlays on top. No network, ever.
import type { Forecast } from '@/core/weather/types'
import type { Scenario } from './scenario-schema'
import type { ForecastRequest, WeatherProvider } from './weather-provider'

export class MockWeatherProvider implements WeatherProvider {
  constructor(
    readonly seed: number,
    readonly scenario?: Scenario,
  ) {}

  async getForecast(_req: ForecastRequest): Promise<Forecast> {
    // Planned: generate seeded baseline hours for [from, to], apply scenario overlays
    // (choosing the latest `versions` entry with issuedAt <= asOf), validate with ForecastSchema.
    throw new Error('Not implemented: MockWeatherProvider.getForecast')
  }
}
