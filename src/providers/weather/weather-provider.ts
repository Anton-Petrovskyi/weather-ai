// The WeatherProvider interface. The POC ships only a deterministic mock; a real Met Office /
// Open-Meteo adapter would implement the same interface behind WEATHER_PROVIDER.
import type { DateTime } from 'luxon'
import type { Forecast } from '@/core/weather/types'

export interface ForecastRequest {
  regionId: string
  from: DateTime
  to: DateTime
  /** The forecast as it was issued at this time (simulated "now"); enables flip-flop scenarios. */
  asOf: DateTime
}

export interface WeatherProvider {
  getForecast(req: ForecastRequest): Promise<Forecast>
}
