import { describe, expect, it } from 'vitest'
import { DEMO_START } from '@/providers/clock/simulated-clock'
import { DEMO_START_LABEL, DEMO_WEEK } from './demo-week'

describe('the demo week', () => {
  it('runs Monday 14 to Sunday 20 June 2027', () => {
    expect(DEMO_WEEK.map((day) => day.label)).toEqual([
      'Mon 14 Jun',
      'Tue 15 Jun',
      'Wed 16 Jun',
      'Thu 17 Jun',
      'Fri 18 Jun',
      'Sat 19 Jun',
      'Sun 20 Jun',
    ])
    expect(DEMO_WEEK.at(-1)?.date).toBe('2027-06-20')
  })

  it('starts where the simulated clock starts', () => {
    expect(DEMO_START.toISO()).toBe('2027-06-14T08:00:00.000+01:00')
    expect(DEMO_START_LABEL).toBe('Mon 14 Jun 08:00')
  })
})
