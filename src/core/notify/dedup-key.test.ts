import { describe, expect, it } from 'vitest'
import { dedupKey } from './dedup-key'

describe('dedupKey', () => {
  it('formats as user:routine:date:kind', () => {
    expect(dedupKey('user-sam', 'r1', '2027-06-15', 'warn')).toBe('user-sam:r1:2027-06-15:warn')
  })

  it('is deterministic', () => {
    expect(dedupKey('u', 'r', '2027-06-15', 'update')).toBe(
      dedupKey('u', 'r', '2027-06-15', 'update'),
    )
  })

  it('differs per kind', () => {
    expect(dedupKey('u', 'r', '2027-06-15', 'warn')).not.toBe(
      dedupKey('u', 'r', '2027-06-15', 'all_clear'),
    )
  })

  it('differs per occurrence date', () => {
    expect(dedupKey('u', 'r', '2027-06-15', 'warn')).not.toBe(
      dedupKey('u', 'r', '2027-06-16', 'warn'),
    )
  })

  it.each(['2027-06-1', '15/06/2027', '2027-06-15T08:00', ''])('rejects bad date %j', (date) => {
    expect(() => dedupKey('u', 'r', date, 'warn')).toThrow(/YYYY-MM-DD/)
  })

  it('rejects empty ids', () => {
    expect(() => dedupKey('', 'r', '2027-06-15', 'warn')).toThrow(/userId/)
    expect(() => dedupKey('u', '', '2027-06-15', 'warn')).toThrow(/routineId/)
  })

  it("rejects ':' in ids", () => {
    expect(() => dedupKey('a:b', 'r', '2027-06-15', 'warn')).toThrow(/userId/)
    expect(() => dedupKey('u', 'r:1', '2027-06-15', 'warn')).toThrow(/routineId/)
  })
})
