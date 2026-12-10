// The demo week: the simulated clock starts Mon 14 Jun 2027 at 08:00 London time, and the demo
// panel offers that day and the six after it. Plain strings and UTC date math (no luxon), so
// the panel can use it in the browser; the server's DEMO_START is built from the same values.

export const DEMO_START_DATE = '2027-06-14'
export const DEMO_START_TIME = '08:00'

const DAYS_IN_DEMO_WEEK = 7
/** "Mon 14 Jun". Calendar dates carry no time zone, so UTC keeps the day from shifting. */
const DAY_LABEL_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

export interface DemoDay {
  /** "2027-06-15" */
  date: string
  /** "Tue 15 Jun" */
  label: string
}

export const DEMO_WEEK: readonly DemoDay[] = Array.from(
  { length: DAYS_IN_DEMO_WEEK },
  (_, offset) => demoDay(offset),
)

/** "Mon 14 Jun 08:00" */
export const DEMO_START_LABEL = `${DAY_LABEL_FORMAT.format(utcDate(DEMO_START_DATE))} ${DEMO_START_TIME}`

function demoDay(daysAfterStart: number): DemoDay {
  const day = utcDate(DEMO_START_DATE)
  day.setUTCDate(day.getUTCDate() + daysAfterStart)
  return { date: day.toISOString().slice(0, 10), label: DAY_LABEL_FORMAT.format(day) }
}

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}
