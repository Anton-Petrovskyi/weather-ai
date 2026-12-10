// Pure weather types shared by core scorers and the weather providers.
// Providers validate their data with Zod schemas typed against these shapes,
// so src/core never has to import from src/providers.

export interface ForecastHour {
  /** Start of the hour, ISO 8601 with offset (Europe/London local time). */
  time: string
  tempC: number
  /** Probability of precipitation, 0–1. */
  rainProb: number
  /** Expected precipitation amount in mm, >= 0. */
  rainMm: number
  windMph: number
  gustMph?: number | undefined
  isDaylight: boolean
}

export interface Forecast {
  regionId: string
  /** When this forecast was issued (ISO 8601). Later issues may differ (flip-flop scenario). */
  issuedAt: string
  hours: ForecastHour[]
}
