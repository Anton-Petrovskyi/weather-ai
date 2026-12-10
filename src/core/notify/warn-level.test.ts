import { describe, expect, it } from 'vitest'
import { describeWarnLevelChange, MAX_WARN_LEVEL, nextWarnLevel } from './warn-level'

describe('nextWarnLevel', () => {
  it('keeps the level after one "Not needed"', () => {
    expect(nextWarnLevel(0.6, 1)).toEqual({ warnAt: 0.6, changed: false })
  })

  it('raises it by 0.1 after the second "Not needed"', () => {
    expect(nextWarnLevel(0.6, 2)).toEqual({ warnAt: 0.7, changed: true })
  })

  it('keeps one decimal (0.7 + 0.1 is 0.8, not 0.7999…)', () => {
    expect(nextWarnLevel(0.7, 2)).toEqual({ warnAt: 0.8, changed: true })
  })

  it('stops at the 0.9 cap', () => {
    expect(nextWarnLevel(0.8, 2)).toEqual({ warnAt: MAX_WARN_LEVEL, changed: true })
    expect(nextWarnLevel(MAX_WARN_LEVEL, 2)).toEqual({ warnAt: 0.9, changed: false })
  })
})

describe('describeWarnLevelChange', () => {
  it('tells the user the new level as a percentage', () => {
    expect(describeWarnLevelChange('cycling', 0.7)).toBe(
      "Got it — I'll only warn you about cycling when rain is 70%+ likely.",
    )
  })
})
