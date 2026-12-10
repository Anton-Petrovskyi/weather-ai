// Number and time formatting shared by the answer templates and the hourly strip, so the chat
// text and the UI always show the same rounded figures.
import { toZonedDateTime } from '../time/local-time'

const PERCENT = 100
/** Chances are shown to the nearest 10%: forecasts are not more precise than that. */
const PERCENT_STEP = 10

/** 0.78 → 80 (a percentage rounded to the nearest 10). */
export function roundedPercent(probability: number): number {
  return Math.round((probability * PERCENT) / PERCENT_STEP) * PERCENT_STEP
}

/** ISO 8601 → London wall-clock "HH:mm". */
export function clockTime(iso: string): string {
  return toZonedDateTime(iso).toFormat('HH:mm')
}
