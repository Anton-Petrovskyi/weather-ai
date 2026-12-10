import { describe, expect, it } from 'vitest'
import { tabIndexAfterKey } from './SidePanelTabs'

describe('tabIndexAfterKey', () => {
  it('moves right and left, wrapping around the ends', () => {
    expect(tabIndexAfterKey(0, 'ArrowRight', 3)).toBe(1)
    expect(tabIndexAfterKey(2, 'ArrowRight', 3)).toBe(0)
    expect(tabIndexAfterKey(0, 'ArrowLeft', 3)).toBe(2)
  })

  it('jumps to the first and last tab with Home and End', () => {
    expect(tabIndexAfterKey(1, 'Home', 3)).toBe(0)
    expect(tabIndexAfterKey(0, 'End', 3)).toBe(2)
  })

  it('ignores other keys', () => {
    expect(tabIndexAfterKey(1, 'Enter', 3)).toBeNull()
  })
})
