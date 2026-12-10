// Reads and writes the demo weather state in data/demo-state.json, like sim-clock-store does
// for the clock: the server reads it on every forecast, so the panel and `demo:reset` (another
// process) always agree on which scenarios are active and which custom events exist.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DemoStateSchema, type DemoWeatherState } from './demo-state'

export const DEFAULT_DEMO_STATE_PATH = './data/demo-state.json'

/** The stored state, or undefined if none has been written yet. */
export function readDemoState(path = DEFAULT_DEMO_STATE_PATH): DemoWeatherState | undefined {
  if (!existsSync(path)) return undefined
  return DemoStateSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}

export function writeDemoState(state: DemoWeatherState, path = DEFAULT_DEMO_STATE_PATH): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`)
}
