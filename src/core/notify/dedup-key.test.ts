import { describe, expect, it } from 'vitest'
import { dedupKey } from './dedup-key'

describe('dedupKey', () => {
  it('formats as user:routine:date:kind', () => {
    expect(dedupKey('user-sam', 'r1', '2026-12-14', 'warn')).toBe('user-sam:r1:2026-12-14:warn')
  })

  it('is deterministic', () => {
    expect(dedupKey('u', 'r', '2026-12-14', 'update')).toBe(
      dedupKey('u', 'r', '2026-12-14', 'update'),
    )
  })

  it('differs per kind', () => {
    expect(dedupKey('u', 'r', '2026-12-14', 'warn')).not.toBe(
      dedupKey('u', 'r', '2026-12-14', 'all_clear'),
    )
  })

  it('differs per occurrence date', () => {
    expect(dedupKey('u', 'r', '2026-12-14', 'warn')).not.toBe(
      dedupKey('u', 'r', '2026-12-15', 'warn'),
    )
  })

  it.each(['2026-12-1', '14/12/2026', '2026-12-14T08:00', ''])('rejects bad date %j', (date) => {
    expect(() => dedupKey('u', 'r', date, 'warn')).toThrow(/YYYY-MM-DD/)
  })

  it('rejects empty ids', () => {
    expect(() => dedupKey('', 'r', '2026-12-14', 'warn')).toThrow(/userId/)
    expect(() => dedupKey('u', '', '2026-12-14', 'warn')).toThrow(/routineId/)
  })

  it("rejects ':' in ids", () => {
    expect(() => dedupKey('a:b', 'r', '2026-12-14', 'warn')).toThrow(/userId/)
    expect(() => dedupKey('u', 'r:1', '2026-12-14', 'warn')).toThrow(/routineId/)
  })
})
