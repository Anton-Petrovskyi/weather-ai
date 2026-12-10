// The mock weather as the demo left it: on every request it reads the demo state (active
// scenarios, custom events) and generates the forecast from those layers.
// It also gives the weather editor the same layered hours for any week (hoursAt).
// MockWeatherProvider stays untouched; this only chooses its scenarios per request.
import type { DateTime } from 'luxon'
import type { Forecast, ForecastHour } from '@/core/weather/types'
import { type DemoWeatherState, demoScenarios } from './demo-state'
import { generateMockForecast, layeredHours } from './mock-weather-provider'
import { type RegionId, regionById } from './regions'
import type { Scenario } from './scenario-schema'
import type { ForecastRequest, WeatherProvider } from './weather-provider'

export interface DemoWeatherOptions {
  seed: number
  fileScenarios: readonly Scenario[]
  /** Current demo state (the server reads data/demo-state.json; tests keep it in memory). */
  readState: () => DemoWeatherState
}

export class DemoWeatherProvider implements WeatherProvider {
  private readonly options: DemoWeatherOptions

  constructor(options: DemoWeatherOptions) {
    this.options = options
  }

  async getForecast(request: ForecastRequest): Promise<Forecast> {
    const { seed, fileScenarios, readState } = this.options
    return generateMockForecast(seed, demoScenarios(fileScenarios, readState()), request)
  }

  /** The effective weather at these hour starts, with scenario versions as issued at asOf. */
  hoursAt(regionId: RegionId, hourStarts: readonly DateTime[], asOf: DateTime): ForecastHour[] {
    const { seed, fileScenarios, readState } = this.options
    const scenarios = demoScenarios(fileScenarios, readState())
    return layeredHours(seed, scenarios, regionById(regionId), hourStarts, asOf)
  }
}
