// Demo state for the DemoPanel and the Today card: loads getDemoState on mount and runs the demo
// actions (time travel, the "Start from scratch" clears, reset). Every action returns the fresh
// DemoState; afterwards we announce "demo changed" so the chat refetches. A change announced
// elsewhere (a routine accepted in chat) reloads the demo state, so the Today card shows it.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClearOutcome, DemoClearResult, DemoState } from '@/lib/proactive-types'
import {
  advanceClock,
  clearPlaces,
  clearRoutines,
  clearWeather,
  getDemoState,
  jumpClock,
  resetDemo,
} from '@/server/demo'
import { announceDemoChanged, onDemoChanged } from './demo-events'
import { errorMessage } from './error-message'

/** What a "Start from scratch" button clears. */
export type ClearTarget = ClearOutcome['cleared']

const CLEAR_ACTIONS: Record<ClearTarget, () => Promise<DemoClearResult>> = {
  weather: () => clearWeather(),
  routines: () => clearRoutines(),
  places: () => clearPlaces(),
}

export interface DemoControls {
  state: DemoState | null
  /** What the last clear removed (and kept); null after any other action. */
  lastClear: ClearOutcome | null
  /** An action is on its way; buttons are disabled. */
  busy: boolean
  error: string | null
  reload: () => Promise<void>
  advance: (minutes: number) => Promise<void>
  /** `localDateTime` is "YYYY-MM-DDTHH:mm" in London time. */
  jump: (localDateTime: string) => Promise<void>
  clear: (target: ClearTarget) => Promise<void>
  reset: () => Promise<void>
}

export function useDemo(): DemoControls {
  const [state, setState] = useState<DemoState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastClear, setLastClear] = useState<ClearOutcome | null>(null)
  /** True while we announce our own change: we already hold that state, no reload needed. */
  const announcingOwnChange = useRef(false)

  const load = useCallback(() => {
    getDemoState()
      .then(setState)
      .catch((loadError: unknown) => setError(errorMessage(loadError)))
  }, [])

  useEffect(load, [load])
  useEffect(
    () =>
      onDemoChanged(() => {
        if (announcingOwnChange.current) return
        // The world moved on (a place added, weather drawn): the last clear's line is stale.
        setLastClear(null)
        load()
      }),
    [load],
  )

  function announceOwnChange() {
    // dispatchEvent runs the listeners synchronously, so the flag covers exactly this event.
    announcingOwnChange.current = true
    announceDemoChanged()
    announcingOwnChange.current = false
  }

  async function run(action: () => Promise<DemoState>, announce = true) {
    setBusy(true)
    setError(null)
    setLastClear(null)
    try {
      setState(await action())
      if (announce) announceOwnChange()
    } catch (actionError) {
      setError(errorMessage(actionError))
    } finally {
      setBusy(false)
    }
  }

  async function clearState(target: ClearTarget): Promise<DemoState> {
    const result = await CLEAR_ACTIONS[target]()
    setLastClear(result.outcome)
    return result.state
  }

  return {
    state,
    lastClear,
    busy,
    error,
    reload: () => run(() => getDemoState(), false),
    advance: (minutes) => run(() => advanceClock({ data: { minutes } })),
    jump: (localDateTime) => run(() => jumpClock({ data: { localDateTime } })),
    clear: (target) => run(() => clearState(target)),
    reset: () => run(() => resetDemo()),
  }
}
