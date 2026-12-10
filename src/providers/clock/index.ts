// Clock factory: picks the implementation from env.CLOCK. The simulated clock starts from the
// persisted sim time (data/sim-clock.json) if present, else DEMO_START.
import type { Env } from '@/config/env'
import type { Clock } from './clock'
import { readSimClock } from './sim-clock-store'
import { DEMO_START, SimulatedClock } from './simulated-clock'
import { SystemClock } from './system-clock'

export type { Clock } from './clock'

export function createClock(env: Pick<Env, 'CLOCK'>): Clock {
  switch (env.CLOCK) {
    case 'system':
      return new SystemClock()
    case 'simulated':
      return new SimulatedClock(readSimClock() ?? DEMO_START)
  }
}
