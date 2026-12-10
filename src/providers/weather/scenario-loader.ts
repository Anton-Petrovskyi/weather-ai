// Reads and validates scenario JSON files. The only file IO in the weather provider:
// everything else works on already-parsed Scenario objects.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Scenario, ScenarioSchema } from './scenario-schema'

export const DEFAULT_SCENARIO_DIR = 'scenarios'

export function loadScenario(path: string): Scenario {
  return ScenarioSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}

/** Every *.json scenario in the directory, sorted by file name. */
export function loadAllScenarios(dir = DEFAULT_SCENARIO_DIR): Scenario[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => loadScenario(join(dir, file)))
}
