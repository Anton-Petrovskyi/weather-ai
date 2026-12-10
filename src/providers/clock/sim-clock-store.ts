// Reads and writes the simulated time in data/sim-clock.json. Plain JSON: { "now": "<ISO>" }.
// The server's FileSimulatedClock reads it on every now(), so scripts (demo:reset) and a
// running server agree on "now" across processes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DateTime } from 'luxon'
import { CLOCK_ZONE } from './clock'

export const DEFAULT_SIM_CLOCK_PATH = './data/sim-clock.json'

/** Returns the stored simulated time, or undefined if none has been written yet. */
export function readSimClock(path = DEFAULT_SIM_CLOCK_PATH): DateTime | undefined {
  if (!existsSync(path)) return undefined
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (typeof raw !== 'object' || raw === null || !('now' in raw) || typeof raw.now !== 'string') {
    throw new Error(`Invalid sim clock file at ${path}: expected { "now": "<ISO>" }`)
  }
  const dt = DateTime.fromISO(raw.now, { zone: CLOCK_ZONE })
  if (!dt.isValid) throw new Error(`Invalid sim clock time in ${path}: ${raw.now}`)
  return dt
}

export function writeSimClock(dt: DateTime, path = DEFAULT_SIM_CLOCK_PATH): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify({ now: dt.setZone(CLOCK_ZONE).toISO() }, null, 2)}\n`)
}
