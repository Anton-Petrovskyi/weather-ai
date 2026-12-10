// Weather provider factory, chosen by env.WEATHER_PROVIDER (only 'mock' in the POC).
import type { Env } from '@/config/env'
import { MockWeatherProvider } from './mock-weather-provider'
import type { Scenario } from './scenario-schema'
import type { WeatherProvider } from './weather-provider'

export type { WeatherProvider } from './weather-provider'

export const DEFAULT_WEATHER_SEED = 42

export function createWeatherProvider(
  env: Pick<Env, 'WEATHER_PROVIDER'>,
  scenario?: Scenario,
): WeatherProvider {
  switch (env.WEATHER_PROVIDER) {
    case 'mock':
      return new MockWeatherProvider(DEFAULT_WEATHER_SEED, scenario)
  }
}
