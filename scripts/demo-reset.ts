// Resets the demo: fresh database (migrate + seed) and the simulated clock back to DEMO_START.
// Run: `bun run demo:reset`.
import { resetDb } from '@/db/reset'
import { writeSimClock } from '@/providers/clock/sim-clock-store'
import { DEMO_START } from '@/providers/clock/simulated-clock'

resetDb()
writeSimClock(DEMO_START)
console.log(
  `✓ demo reset: database seeded, simulated time = ${DEMO_START.toFormat('cccc d LLL yyyy HH:mm ZZZZ')}`,
)
