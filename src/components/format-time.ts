// Formatting helpers for simulated times in the UI. The server sends ISO 8601 instants; the user
// lives in the UK, so everything is shown in Europe/London whatever the browser's time zone.
// Plain Intl (no luxon) keeps the client bundle small.

const LONDON_TIME_ZONE = 'Europe/London'

const LONDON_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: LONDON_TIME_ZONE,
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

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

interface LondonParts {
  weekday: string
  year: string
  month: string
  day: string
  hour: string
  minute: string
}

function londonPartsOf(iso: string): LondonParts {
  const parts: Record<string, string> = {}
  for (const part of LONDON_PARTS.formatToParts(new Date(iso))) parts[part.type] = part.value
  return {
    weekday: parts.weekday ?? '',
    year: parts.year ?? '',
    month: parts.month ?? '',
    day: parts.day ?? '',
    hour: parts.hour ?? '',
    minute: parts.minute ?? '',
  }
}

/** "17:45" */
export function formatLondonClock(iso: string): string {
  const { hour, minute } = londonPartsOf(iso)
  return `${hour}:${minute}`
}

/** "Tue 17:45" */
export function formatLondonTime(iso: string): string {
  const { weekday } = londonPartsOf(iso)
  return `${weekday} ${formatLondonClock(iso)}`
}

/** "Tue 15 Jun" */
export function formatLondonDay(iso: string): string {
  const { weekday, month, day } = londonPartsOf(iso)
  const monthName = MONTH_NAMES[Number(month) - 1] ?? month
  return `${weekday} ${day} ${monthName}`
}

/** "Tue 15 Jun 17:45" */
export function formatLondonDateTime(iso: string): string {
  return `${formatLondonDay(iso)} ${formatLondonClock(iso)}`
}

/** London calendar date, "2027-06-15". */
export function londonDateOf(iso: string): string {
  const { year, month, day } = londonPartsOf(iso)
  return `${year}-${month}-${day}`
}

/** The jumpClock input: a local date ("2027-06-15") and time ("16:00") → "2027-06-15T16:00". */
export function toLocalDateTime(date: string, time: string): string {
  return `${date}T${time}`
}

/** A London calendar date "2027-06-15" → "Tue 15 Jun" (noon UTC is that date in London too). */
export function formatLocalDay(localDate: string): string {
  return formatLondonDay(`${localDate}T12:00:00Z`)
}

/** A London wall-clock "2027-06-15T16:00" → "Tue 15 Jun 16:00" (no instant needed). */
export function formatLocalDateTime(localDateTime: string): string {
  return `${formatLocalDay(localDateTime.slice(0, 10))} ${localDateTime.slice(11, 16)}`
}
