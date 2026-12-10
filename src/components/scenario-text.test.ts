import { describe, expect, it } from 'vitest'
import type { ScenarioVersionRow, UpcomingBlock } from '@/lib/weather-editor-types'
import {
  ghostLabel,
  ghostTooltip,
  regionBadgeTitle,
  scenarioChipLabel,
  scenarioChipTitle,
  versionRowText,
  versionStatusMark,
} from './scenario-text'

function ghost(overrides: Partial<UpcomingBlock> = {}): UpcomingBlock {
  return {
    id: 'commute-rain@2027-06-15T15:00#2',
    scenarioId: 'commute-rain',
    issuedAt: '2027-06-15T15:00',
    from: '2027-06-15T18:00',
    to: '2027-06-15T20:00',
    set: { rainProb: 0.85, rainMm: 2.5 },
    ...overrides,
  }
}

function row(issuedAt: string | null, ...rainChances: number[]): ScenarioVersionRow {
  return {
    issuedAt,
    status: 'later',
    overlays: rainChances.map((rainProb, index) => ({
      from: `2027-06-16T${17 + index}:00`,
      to: `2027-06-16T${18 + index}:00`,
      set: { rainProb, rainMm: rainProb >= 0.6 ? 1.8 : 0 },
    })),
  }
}

describe('scenario chips', () => {
  it('names the scenario', () => {
    expect(scenarioChipLabel({ id: 'commute-rain' })).toBe('📋 commute-rain')
  })

  it('uses the description as the tooltip', () => {
    expect(scenarioChipTitle({ description: 'Rain at 17:00.' })).toBe(
      'Rain at 17:00.\nClick for its forecast versions.',
    )
  })
})

describe('ghostLabel', () => {
  it('gives the issue time, then the type and rain chance', () => {
    expect(ghostLabel(ghost())).toBe('⏳ From 15:00: 🌧 Rain 85%')
  })

  it('names the issue day when it differs from the block day', () => {
    expect(ghostLabel(ghost({ issuedAt: '2027-06-14T20:00' }))).toBe(
      '⏳ From Mon 20:00: 🌧 Rain 85%',
    )
  })

  it('shows the key numbers when no rain chance is set', () => {
    expect(ghostLabel(ghost({ set: { tempC: 31 } }))).toBe('⏳ From 15:00: 🌡 Heat 31°C')
  })

  it('says in the tooltip that the ghost is not in effect yet', () => {
    expect(ghostTooltip(ghost())).toContain('commute-rain, not in effect yet')
  })
})

describe('versionRowText', () => {
  it('renders the flip-flop timeline one version per row', () => {
    const rows = [
      row('2027-06-16T15:30', 0.7),
      row('2027-06-16T16:00', 0.15),
      row('2027-06-16T16:30', 0.65),
    ]
    expect(rows.map(versionRowText)).toEqual([
      '15:30 🌧 70% · 17:00–18:00',
      '16:00 ⛅ 15% · 17:00–18:00',
      '16:30 🌧 65% · 17:00–18:00',
    ])
  })

  it('gives the rain range and the hours covered by several overlays', () => {
    expect(versionRowText(row('2027-06-16T15:00', 0.1, 0.65, 0.85))).toBe(
      '15:00 🌧 10–85% · 17:00–20:00',
    )
  })

  it('shows plain overlays as Always', () => {
    expect(versionRowText(row(null, 0.05))).toBe('Always ☀️ 5% · 17:00–18:00')
  })
})

describe('versionStatusMark and regionBadgeTitle', () => {
  it('marks the current and next versions', () => {
    expect(versionStatusMark('current')).toBe('← current')
    expect(versionStatusMark('next')).toBe('next')
    expect(versionStatusMark('later')).toBe('')
  })

  it('counts the changes in the badge tooltip', () => {
    expect(regionBadgeTitle(1)).toBe('1 weather change this week (scenarios and custom events)')
  })
})
