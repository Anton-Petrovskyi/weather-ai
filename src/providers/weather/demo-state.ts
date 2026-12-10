// What the demo controls about the weather: which file scenarios are active and the custom
// events drawn in the weather editor. The mock weather is built from this on every request, so
// a change shows up at once in the chat, engine and panels.
import { z } from 'zod'
import {
  CustomWeatherEventSchema,
  customWeatherScenarios,
  scenarioAsCustomEvents,
} from './custom-weather'
import type { Scenario } from './scenario-schema'

/**
 * z.object drops unknown keys, so a demo-state.json from before still loads: its `published`
 * forecast presets (a removed feature) are ignored.
 */
export const DemoStateSchema = z.object({
  activeScenarioIds: z.array(z.string()),
  /** Missing in a demo-state.json written before the weather editor existed. */
  customWeather: z.array(CustomWeatherEventSchema).default([]),
})

export type DemoWeatherState = z.infer<typeof DemoStateSchema>

/** A scenario whose forecast changes by issue time (commute-rain, flip-flop). */
export function hasVersions(scenario: Scenario): boolean {
  return (scenario.versions ?? []).length > 0
}

/**
 * Default and after a reset: the versioned scenarios stay active, locked scenarios (their
 * changing forecast is the point of the demo); every plain scenario becomes editable custom
 * events, so the calendar starts full of weather the user can drag, edit or clear.
 */
export function defaultDemoState(fileScenarios: readonly Scenario[]): DemoWeatherState {
  return {
    activeScenarioIds: fileScenarios.filter(hasVersions).map((scenario) => scenario.id),
    customWeather: fileScenarios
      .filter((scenario) => !hasVersions(scenario))
      .flatMap(scenarioAsCustomEvents),
  }
}

/** The Demo panel's "Clear weather": no scenario, no custom events: sunny everywhere. */
export function emptyDemoState(): DemoWeatherState {
  return { activeScenarioIds: [], customWeather: [] }
}

/**
 * The layers in the order they apply (later ones win where they overlap): active file
 * scenarios, then the custom events.
 */
export function demoScenarios(
  fileScenarios: readonly Scenario[],
  state: DemoWeatherState,
): Scenario[] {
  const active = fileScenarios.filter((scenario) => state.activeScenarioIds.includes(scenario.id))
  return [...active, ...customWeatherScenarios(state.customWeather)]
}
