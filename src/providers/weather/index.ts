// Weather provider factory, chosen by env.WEATHER_PROVIDER (only 'mock' in the POC).
import type { Env } from '@/config/env'
import { MockWeatherProvider } from './mock-weather-provider'
import type { Scenario } from './scenario-schema'
import type { WeatherProvider } from './weather-provider'

export { nearestRegion, REGION_IDS, REGIONS, type Region, type RegionId } from './regions'
export { loadAllScenarios, loadScenario } from './scenario-loader'
export type { Scenario } from './scenario-schema'
export type { ForecastRequest, WeatherProvider } from './weather-provider'

export const DEFAULT_WEATHER_SEED = 42

export function createWeatherProvider(
  env: Pick<Env, 'WEATHER_PROVIDER'>,
  scenarios: Scenario[] = [],
): WeatherProvider {
  switch (env.WEATHER_PROVIDER) {
    case 'mock':
      return new MockWeatherProvider({ seed: DEFAULT_WEATHER_SEED, scenarios })
  }
}
