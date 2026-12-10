// Pure weather types shared by core scorers and the weather providers.
// Providers validate their data with Zod schemas typed against these shapes,
// so src/core never has to import from src/providers.
// A Forecast mirrors the real tower API: 48 hourly points + 7 daily points for one location.

export interface ForecastHour {
  /** Start of the hour, ISO 8601 with offset (Europe/London local time). */
  time: string
  tempC: number
  /** Probability of precipitation, 0–1. */
  rainProb: number
  /** Expected precipitation amount in mm for the hour, >= 0. */
  rainMm: number
  windMph: number
  gustMph: number
  isDaylight: boolean
}

/**
 * One day's summary, like a Met Office day forecast: rain, wind and gusts cover the DAYTIME
 * hours 07:00–21:00 local (a breezy night does not spoil a calm day); temperatures cover the
 * whole calendar date, so minTempC is usually the overnight low.
 */
export interface ForecastDay {
  /** Local calendar date, YYYY-MM-DD (Europe/London). */
  date: string
  /** Whole-day low. */
  minTempC: number
  /** Whole-day high. */
  maxTempC: number
  /** Probability of any meaningful rain during the daytime, 0–1. */
  rainProb: number
  /** Total expected precipitation over the daytime in mm. */
  rainMm: number
  /** Strongest daytime wind. */
  maxWindMph: number
  /** Strongest daytime gust. */
  maxGustMph: number
  /** ISO 8601 with offset. */
  sunrise: string
  sunset: string
}

export interface Forecast {
  regionId: string
  /** When this forecast was issued (ISO 8601). Later issues may differ (flip-flop scenario). */
  issuedAt: string
  /** 48 consecutive hours starting at the hour containing the request's asOf time. */
  hours: ForecastHour[]
  /** 7 days starting with asOf's local date. */
  days: ForecastDay[]
}
