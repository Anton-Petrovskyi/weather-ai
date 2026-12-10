// The fair-weather numbers behind the mock baseline. Deliberately unrealistic: every region,
// every hour, day and night, is the same calm, warm, dry weather, so that anything else (rain,
// wind, cold) is an explicit event on top (a file scenario or a custom event
// from the weather editor). See ADR-008.

/** The flat temperature, °C; seeded noise keeps it within 22–24°C. */
export const FAIR_TEMP_C = 23

/** Seeded noise (±0.9°C in all): a day runs a little warmer or cooler, each hour wobbles. */
export const DAY_TEMP_NOISE_C = 0.5
export const HOUR_TEMP_NOISE_C = 0.4

/** Light breeze: wind in [MIN_WIND_MPH, MIN_WIND_MPH + WIND_RANGE_MPH]. */
export const MIN_WIND_MPH = 3
export const WIND_RANGE_MPH = 5

/** Gusts are this multiple of the wind, plus up to GUST_FACTOR_RANGE more (8 mph → ≤ 12). */
export const MIN_GUST_FACTOR = 1.3
export const GUST_FACTOR_RANGE = 0.2

/** Never more than a slight chance of rain, and never any amount. */
export const MAX_BASELINE_RAIN_PROB = 0.05
