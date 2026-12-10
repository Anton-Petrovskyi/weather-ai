import { describe, expect, it } from 'vitest'
import { quickRepliesFor } from './quick-replies'

describe('quickRepliesFor', () => {
  it('offers to leave earlier for a ride', () => {
    expect(quickRepliesFor('cycling')).toEqual([
      'What if I leave earlier?',
      'Show the hourly forecast',
    ])
  })

  it('offers to go earlier for anything else', () => {
    expect(quickRepliesFor('custom:soccer')[0]).toBe('What if I go earlier?')
  })
})
