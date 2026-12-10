// Time types shared by core/time and the scorers: a window of time, which forecast resolution
// can answer it, and how confident that answer is. They live here so core/time never has to
// import from core/activities.

/** A time span, ISO 8601 with offset (Europe/London). `end` is exclusive. */
export interface TimeSpan {
  start: string
  end: string
}

/**
 * Which forecast resolution answered the question:
 * - hourly: window within the 48 hourly points -> exact times allowed in answers
 * - daily: window on days 3–7 -> "likely/looks" wording, no hours
 * - beyond: further than the 7 daily points -> "can't forecast that far", no verdict data
 */
export type Horizon = 'hourly' | 'daily' | 'beyond'

/** high: hourly within 24h; medium: hourly 24–48h; low: daily. */
export type Confidence = 'high' | 'medium' | 'low'
