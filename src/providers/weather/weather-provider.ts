// The WeatherProvider interface. It mirrors the real tower API: any UK point in, 48 hourly and
// 7 daily points out. The POC ships only a deterministic mock; a real Met Office / Open-Meteo
// adapter would implement the same interface behind WEATHER_PROVIDER.
import type { DateTime } from 'luxon'
import type { Forecast } from '@/core/weather/types'

export interface ForecastRequest {
  lat: number
  lon: number
  /**
   * The simulated "now": the forecast as issued at this time (enables flip-flop scenarios).
   * Hours start at the hour containing asOf; days start at asOf's London date.
   */
  asOf: DateTime
}

export interface WeatherProvider {
  getForecast(request: ForecastRequest): Promise<Forecast>
}
