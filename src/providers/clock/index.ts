// Clock factory: picks the implementation from env.CLOCK. The simulated clock reads the
// persisted sim time (data/sim-clock.json) on every call, falling back to DEMO_START.
import type { Env } from '@/config/env'
import type { Clock } from './clock'
import { FileSimulatedClock } from './file-simulated-clock'
import { SystemClock } from './system-clock'

export type { Clock } from './clock'

export function createClock(env: Pick<Env, 'CLOCK'>): Clock {
  switch (env.CLOCK) {
    case 'system':
      return new SystemClock()
    case 'simulated':
      return new FileSimulatedClock()
  }
}
