// Calendar maths for the weather editor's week grid, on London wall-clock strings: Monday week
// starts, the week label, and positions in the week ("hour index" 0 = Monday 00:00, 167 =
// Sunday 23:00; "slot index" counts quarter hours the same way; "week minute" likewise). Wall-clock time, not elapsed time: the grid has 24 rows
// every day, DST days included. Plain strings and UTC date math (no luxon), so the browser can use it.

export const DAYS_PER_WEEK = 7
export const HOURS_PER_DAY = 24
export const HOURS_PER_WEEK = DAYS_PER_WEEK * HOURS_PER_DAY
export const MINUTES_PER_HOUR = 60
export const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR
/** The grid snaps custom events to quarter hours: one slot. */
export const SLOT_MINUTES = 15
export const SLOTS_PER_HOUR = MINUTES_PER_HOUR / SLOT_MINUTES
export const SLOTS_PER_DAY = HOURS_PER_DAY * SLOTS_PER_HOUR
export const SLOTS_PER_WEEK = DAYS_PER_WEEK * SLOTS_PER_DAY

const MS_PER_MINUTE = 60_000
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE
/** getUTCDay() numbers Sunday 0 … Saturday 6; the week starts on Monday. */
const DAYS_SINCE_MONDAY = [6, 0, 1, 2, 3, 4, 5]
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function utcMidnight(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

function dateText(day: Date): string {
  return day.toISOString().slice(0, 10)
}

/** "2027-06-15" plus 3 days → "2027-06-18" (negative days go back). */
export function addDays(date: string, days: number): string {
  return dateText(new Date(utcMidnight(date).getTime() + days * MS_PER_DAY))
}

/** The Monday of the week containing `date`. */
export function weekStartOf(date: string): string {
  const weekday = utcMidnight(date).getUTCDay()
  return addDays(date, -(DAYS_SINCE_MONDAY[weekday] ?? 0))
}

/** The seven dates of the week, Monday first. */
export function weekDates(weekStart: string): string[] {
  return Array.from({ length: DAYS_PER_WEEK }, (_, offset) => addDays(weekStart, offset))
}

/** "14–20 Jun 2027", "28 Jun – 4 Jul 2027" or "27 Dec 2027 – 2 Jan 2028". */
export function weekLabel(weekStart: string): string {
  const first = utcMidnight(weekStart)
  const last = utcMidnight(addDays(weekStart, DAYS_PER_WEEK - 1))
  const lastText = `${last.getUTCDate()} ${monthName(last)} ${last.getUTCFullYear()}`
  if (first.getUTCFullYear() !== last.getUTCFullYear()) {
    return `${first.getUTCDate()} ${monthName(first)} ${first.getUTCFullYear()} – ${lastText}`
  }
  if (first.getUTCMonth() !== last.getUTCMonth()) {
    return `${first.getUTCDate()} ${monthName(first)} – ${lastText}`
  }
  return `${first.getUTCDate()}–${lastText}`
}

function monthName(day: Date): string {
  return MONTH_NAMES[day.getUTCMonth()] ?? ''
}

/** Minutes from the week's Monday 00:00 to a local "YYYY-MM-DDTHH:mm" (negative before it). */
export function weekMinuteOf(weekStart: string, localDateTime: string): number {
  const millis = Date.parse(`${localDateTime}:00Z`) - utcMidnight(weekStart).getTime()
  return Math.round(millis / MS_PER_MINUTE)
}

/** The hour cell a local time falls in, as a week hour index (may lie outside 0–167). */
export function hourIndexOf(weekStart: string, localDateTime: string): number {
  return Math.floor(weekMinuteOf(weekStart, localDateTime) / MINUTES_PER_HOUR)
}

/** The local "YYYY-MM-DDTHH:00" at a week hour index (outside 0–167 runs into other weeks). */
export function localDateTimeAt(weekStart: string, hourIndex: number): string {
  const dayOffset = Math.floor(hourIndex / HOURS_PER_DAY)
  const hour = hourIndex - dayOffset * HOURS_PER_DAY
  return `${addDays(weekStart, dayOffset)}T${String(hour).padStart(2, '0')}:00`
}

/** The quarter-hour slot a local time falls in, as a week slot index (may lie outside the week). */
export function slotIndexOf(weekStart: string, localDateTime: string): number {
  return Math.floor(weekMinuteOf(weekStart, localDateTime) / SLOT_MINUTES)
}

/** The local "YYYY-MM-DDTHH:mm" at a week slot index (outside the week runs into other weeks). */
export function localDateTimeAtSlot(weekStart: string, slotIndex: number): string {
  const dayOffset = Math.floor(slotIndex / SLOTS_PER_DAY)
  const minuteOfDay = (slotIndex - dayOffset * SLOTS_PER_DAY) * SLOT_MINUTES
  const hour = String(Math.floor(minuteOfDay / MINUTES_PER_HOUR)).padStart(2, '0')
  const minute = String(minuteOfDay % MINUTES_PER_HOUR).padStart(2, '0')
  return `${addDays(weekStart, dayOffset)}T${hour}:${minute}`
}

/** Wall-clock minutes from one local time to another, e.g. 16:45 → 18:15 = 90. */
export function wallClockMinutesBetween(from: string, to: string): number {
  return (Date.parse(`${to}:00Z`) - Date.parse(`${from}:00Z`)) / MS_PER_MINUTE
}

/** Wall-clock hours from one local time to another, e.g. 16:00 → 20:00 = 4. */
export function wallClockHoursBetween(from: string, to: string): number {
  return (Date.parse(`${to}:00Z`) - Date.parse(`${from}:00Z`)) / (MINUTES_PER_HOUR * MS_PER_MINUTE)
}

/** True for a real calendar date "YYYY-MM-DD" (not "2027-02-30"). */
export function isCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = utcMidnight(date)
  return !Number.isNaN(parsed.getTime()) && dateText(parsed) === date
}
