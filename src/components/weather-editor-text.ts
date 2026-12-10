// The weather editor's words: hour tooltips, event time spans, aria labels, where a read-only
// block comes from, overlap notes, the day header summary and routine marker text. Pure, so it
// is tested without a browser; dates are London wall-clock strings formatted via format-time.
import type { SlotRange } from '@/lib/grid-drag'
import type {
  RegionTab,
  WeekEvent,
  WeekEventSource,
  WeekHour,
  WeekRoutine,
} from '@/lib/weather-editor-types'
import {
  classifyWeather,
  formatField,
  kindTitle,
  WEATHER_KIND_INFO,
  worstKind,
} from '@/lib/weather-kinds'
import { addDays, MINUTES_PER_HOUR, wallClockMinutesBetween } from '@/lib/week-calendar'
import { formatLocalDateTime, formatLocalDay } from './format-time'

/** By the activity's slug: built-ins by id, the seeded custom ones by their id's last part. */
const ACTIVITY_ICONS: Record<string, string> = {
  cycling: '🚲',
  umbrella: '☂️',
  beach: '🏖',
  soccer: '⚽',
  swimming: '🏊',
}
const DEFAULT_ACTIVITY_ICON = '📍'

export function datePart(localDateTime: string): string {
  return localDateTime.slice(0, 10)
}

export function clockPart(localDateTime: string): string {
  return localDateTime.slice(11, 16)
}

/** "Tue 15 Jun 17:00 · rain 85% · 2.5 mm · 14°C · wind 14 mph, gusts 26" */
export function hourTooltip(localDateTime: string, hour: WeekHour): string {
  return [
    formatLocalDateTime(localDateTime),
    `rain ${formatField('rainProb', hour.rainProb)}`,
    `${hour.rainMm} mm`,
    formatField('tempC', hour.tempC),
    `wind ${Math.round(hour.windMph)} mph, gusts ${Math.round(hour.gustMph)}`,
  ].join(' · ')
}

/** True when the event ends on its start day (an end at the next midnight counts too). */
function endsOnStartDay(from: string, to: string): boolean {
  if (datePart(to) === datePart(from)) return true
  return clockPart(to) === '00:00' && datePart(to) === addDays(datePart(from), 1)
}

/** "16:00–20:00", or "Tue 22:00 → Wed 06:00" across days. */
export function timeRange(from: string, to: string): string {
  if (endsOnStartDay(from, to)) return `${clockPart(from)}–${clockPart(to)}`
  return `${weekdayClock(from)} → ${weekdayClock(to)}`
}

/** "4 h", "1 h 30 min" or "45 min". */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  const rest = minutes % MINUTES_PER_HOUR
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** "16:45–18:15 · 1 h 30 min", or "Tue 22:00 → Wed 06:00 · 8 h" across days. */
export function eventSpan(from: string, to: string): string {
  return `${timeRange(from, to)} · ${durationText(wallClockMinutesBetween(from, to))}`
}

/** "Tue 22:00" */
export function weekdayClock(localDateTime: string): string {
  return `${formatLocalDay(datePart(localDateTime)).slice(0, 3)} ${clockPart(localDateTime)}`
}

/** "Rain, Tue 15 Jun 16:00 to 20:00, edit" (or "…, read-only, from scenario commute-rain"). */
export function eventAriaLabel(event: Pick<WeekEvent, 'from' | 'to' | 'set' | 'source'>): string {
  const { label } = WEATHER_KIND_INFO[classifyWeather(event.set)]
  const end = endsOnStartDay(event.from, event.to)
    ? clockPart(event.to)
    : formatLocalDateTime(event.to)
  const action = event.source.kind === 'custom' ? 'edit' : `read-only, ${sourceNote(event.source)}`
  return `${label}, ${formatLocalDateTime(event.from)} to ${end}, ${action}`
}

/** Where a block comes from, for its tooltip and popover. */
export function sourceNote(source: WeekEventSource): string {
  switch (source.kind) {
    case 'custom':
      return 'Custom event: drag to move, drag its edges to resize'
    case 'scenario':
      return `From scenario ${source.scenarioId}: its 📋 chip shows the forecast versions`
  }
}

/** A read-only block's first line, naming where it comes from; empty for custom events. */
export function blockSourceLabel(source: WeekEventSource): string {
  switch (source.kind) {
    case 'custom':
      return ''
    case 'scenario':
      return `🔒 ${source.scenarioId}`
  }
}

function overlaps(first: Pick<WeekEvent, 'from' | 'to'>, second: Pick<WeekEvent, 'from' | 'to'>) {
  return first.from < second.to && second.from < first.to
}

/** "Overlaps 🌧 Rain 18:00–20:00 · 2 h; this event wins" for every other block it overlaps. */
export function overlapNotes(
  event: Pick<WeekEvent, 'id' | 'from' | 'to' | 'layer'>,
  events: readonly WeekEvent[],
): string[] {
  return events
    .filter((other) => other.id !== event.id && overlaps(event, other))
    .map((other) => {
      const name = `${kindTitle(classifyWeather(other.set))} ${eventSpan(other.from, other.to)}`
      const winner = other.layer < event.layer ? 'this event wins' : 'that one wins'
      return `Overlaps ${name}; ${winner} where they overlap`
    })
}

/** "☀️ 25°": the icon of the day's worst weather and its highest temperature. */
export function daySummary(dayHours: readonly WeekHour[]): string {
  if (dayHours.length === 0) return ''
  const maxTemp = Math.round(Math.max(...dayHours.map((hour) => hour.tempC)))
  return `${WEATHER_KIND_INFO[worstKind(dayHours)].icon} ${maxTemp}°`
}

/** "🚲 17:45–18:20 Ride home" */
export function routineText(routine: WeekRoutine): string {
  const span = `${clockPart(routine.departAt)}–${clockPart(routine.arriveAt)}`
  return `${activityIcon(routine.activityId)} ${span} ${routine.label}`
}

/** "🚲" for cycling, "🏊" for a custom activity id "custom:user-sam:swimming", "📍" otherwise. */
export function activityIcon(activityId: string): string {
  const slug = activityId.split(':').at(-1) ?? activityId
  return ACTIVITY_ICONS[slug] ?? DEFAULT_ACTIVITY_ICON
}

/** "16:45–18:15 · 1 h 30 min" for a range being drawn. */
export function rangeSpan(range: SlotRange, toLocal: (slotIndex: number) => string): string {
  return eventSpan(toLocal(range.start), toLocal(range.end))
}

/** "London · Home, Work", or just "Brighton". */
export function regionTabLabel(tab: Pick<RegionTab, 'name' | 'places'>): string {
  return tab.places.length === 0 ? tab.name : `${tab.name} · ${tab.places.join(', ')}`
}
