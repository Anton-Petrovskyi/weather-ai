import { describe, expect, it } from 'vitest'
import type { WeekEvent, WeekHour } from '@/lib/weather-editor-types'
import {
  blockSourceLabel,
  daySummary,
  eventAriaLabel,
  eventSpan,
  hourTooltip,
  overlapNotes,
  regionTabLabel,
  routineText,
  sourceNote,
  timeRange,
} from './weather-editor-text'

const FAIR_HOUR: WeekHour = {
  tempC: 23.4,
  rainProb: 0.03,
  rainMm: 0,
  windMph: 5,
  gustMph: 7,
  isDaylight: true,
}

function weekEvent(overrides: Partial<WeekEvent> = {}): WeekEvent {
  return {
    id: 'cw-1',
    from: '2027-06-15T16:00',
    to: '2027-06-15T20:00',
    set: { rainProb: 0.75, rainMm: 1.5 },
    source: { kind: 'custom' },
    layer: 3,
    ...overrides,
  }
}

describe('hourTooltip', () => {
  it('gives the full numbers of the hour', () => {
    const hour = { ...FAIR_HOUR, rainProb: 0.85, rainMm: 2.5, tempC: 14, windMph: 14, gustMph: 26 }
    expect(hourTooltip('2027-06-15T17:00', hour)).toBe(
      'Tue 15 Jun 17:00 · rain 85% · 2.5 mm · 14°C · wind 14 mph, gusts 26',
    )
  })
})

describe('eventSpan', () => {
  it('shows times and hours within a day', () => {
    expect(eventSpan('2027-06-15T16:00', '2027-06-15T20:00')).toBe('16:00–20:00 · 4 h')
  })

  it('treats an end at the next midnight as the same day', () => {
    expect(eventSpan('2027-06-15T22:00', '2027-06-16T00:00')).toBe('22:00–00:00 · 2 h')
  })

  it('shows quarter-hour times and minutes', () => {
    expect(eventSpan('2027-06-15T16:45', '2027-06-15T18:15')).toBe('16:45–18:15 · 1 h 30 min')
    expect(eventSpan('2027-06-15T17:15', '2027-06-15T17:45')).toBe('17:15–17:45 · 30 min')
  })

  it('names the days when the event spans them', () => {
    expect(eventSpan('2027-06-15T22:00', '2027-06-16T06:00')).toBe('Tue 22:00 → Wed 06:00 · 8 h')
  })
})

describe('timeRange', () => {
  it('drops the hour count of eventSpan', () => {
    expect(timeRange('2027-06-16T17:00', '2027-06-16T19:00')).toBe('17:00–19:00')
    expect(timeRange('2027-06-19T07:00', '2027-06-20T19:00')).toBe('Sat 07:00 → Sun 19:00')
  })
})

describe('blockSourceLabel', () => {
  it('names the scenario on a read-only block', () => {
    expect(blockSourceLabel({ kind: 'scenario', scenarioId: 'commute-rain' })).toBe(
      '🔒 commute-rain',
    )
    expect(blockSourceLabel({ kind: 'custom' })).toBe('')
  })
})

describe('eventAriaLabel', () => {
  it('names a custom event as editable', () => {
    expect(eventAriaLabel(weekEvent())).toBe('Rain, Tue 15 Jun 16:00 to 20:00, edit')
  })

  it('names a scenario block as read-only and says where it comes from', () => {
    const block = weekEvent({ source: { kind: 'scenario', scenarioId: 'commute-rain' } })
    expect(eventAriaLabel(block)).toBe(
      'Rain, Tue 15 Jun 16:00 to 20:00, read-only, From scenario commute-rain: its 📋 chip shows the forecast versions',
    )
  })

  it('gives the full end when the event crosses midnight', () => {
    expect(eventAriaLabel(weekEvent({ to: '2027-06-16T06:00' }))).toBe(
      'Rain, Tue 15 Jun 16:00 to Wed 16 Jun 06:00, edit',
    )
  })
})

describe('sourceNote', () => {
  it('points read-only blocks at the control that changes them', () => {
    expect(sourceNote({ kind: 'scenario', scenarioId: 'flip-flop' })).toContain('flip-flop')
  })
})

describe('overlapNotes', () => {
  const scenario = weekEvent({
    id: 'commute-rain#2',
    from: '2027-06-15T18:00',
    set: { rainProb: 0.85, rainMm: 2.5 },
    source: { kind: 'scenario', scenarioId: 'commute-rain' },
    layer: 1,
  })

  it('says the higher layer wins where blocks overlap', () => {
    expect(overlapNotes(weekEvent(), [weekEvent(), scenario])).toEqual([
      'Overlaps 🌧 Rain 18:00–20:00 · 2 h; this event wins where they overlap',
    ])
    expect(overlapNotes(scenario, [weekEvent(), scenario])).toEqual([
      'Overlaps 🌧 Rain 16:00–20:00 · 4 h; that one wins where they overlap',
    ])
  })

  it('ignores blocks that only touch', () => {
    const later = weekEvent({ id: 'cw-2', from: '2027-06-15T20:00', to: '2027-06-15T21:00' })
    expect(overlapNotes(weekEvent(), [later])).toEqual([])
  })
})

describe('daySummary', () => {
  it('shows a fair day as sunny with its high', () => {
    expect(daySummary([FAIR_HOUR, { ...FAIR_HOUR, tempC: 24.6 }])).toBe('☀️ 25°')
  })

  it('shows the worst weather of the day', () => {
    expect(daySummary([FAIR_HOUR, { ...FAIR_HOUR, rainProb: 0.85, rainMm: 2.5, tempC: 19 }])).toBe(
      '🌧 23°',
    )
  })
})

describe('routineText and regionTabLabel', () => {
  it('describes the ride home bar', () => {
    const ride = {
      activityId: 'cycling',
      label: 'Ride home',
      departAt: '2027-06-15T17:45',
      arriveAt: '2027-06-15T18:20',
    }
    expect(routineText(ride)).toBe('🚲 17:45–18:20 Ride home')
  })

  it('lists the places in a region tab', () => {
    expect(regionTabLabel({ name: 'London', places: ['Home', 'Work'] })).toBe('London · Home, Work')
    expect(regionTabLabel({ name: 'Brighton', places: [] })).toBe('Brighton')
  })
})
