// Resets the demo while the server may be running: clears and reseeds the database in place
// (the file stays, so open connections remain valid) and sets the simulated clock back to
// DEMO_START (the server reads it on every call). Run: `bun run demo:reset`.
import { getEnv } from '@/config/env'
import { reseedInPlace } from '@/db/reseed'
import { writeSimClock } from '@/providers/clock/sim-clock-store'
import { DEMO_START } from '@/providers/clock/simulated-clock'

reseedInPlace(getEnv().DATABASE_URL)
writeSimClock(DEMO_START)
console.log(
  `✓ demo reset: database reseeded in place, simulated time = ${DEMO_START.toFormat('cccc d LLL yyyy HH:mm ZZZZ')}`,
)
