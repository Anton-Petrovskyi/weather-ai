// Resets the demo while the server may be running: clears and reseeds the database in place
// (the file stays, so open connections remain valid), sets the simulated clock back to
// DEMO_START and the demo weather back to its defaults: versioned scenarios active, plain
// scenarios as editable custom events (the server reads both files on every call).
// Run: `bun run demo:reset`.
import { getEnv } from '@/config/env'
import { reseedInPlace } from '@/db/reseed'
import { writeSimClock } from '@/providers/clock/sim-clock-store'
import { DEMO_START } from '@/providers/clock/simulated-clock'
import { loadAllScenarios } from '@/providers/weather'
import { defaultDemoState } from '@/providers/weather/demo-state'
import { writeDemoState } from '@/providers/weather/demo-state-store'

reseedInPlace(getEnv().DATABASE_URL)
writeSimClock(DEMO_START)
writeDemoState(defaultDemoState(loadAllScenarios()))
console.log(
  `✓ demo reset: database reseeded in place, default weather (versioned scenarios + editable events), simulated time = ${DEMO_START.toFormat('cccc d LLL yyyy HH:mm ZZZZ')}`,
)
