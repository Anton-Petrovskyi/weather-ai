// The weather editor's data: the shown region and week (by default the week of the simulated
// now), the week view from getWeatherWeek, saving / deleting custom events and removing a
// scenario. Every change ticks on the server; afterwards it refetches and announces a demo
// change, so the Demo panel's last check, the chat and the Today card refresh. It refetches on
// every demo change from elsewhere too (clock moved, weather cleared, reset, tick run).
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CustomWeatherInput } from '@/lib/custom-weather'
import type { WeatherWeekView } from '@/lib/weather-editor-types'
import { weekStartOf } from '@/lib/week-calendar'
import { isRegionId, type RegionId } from '@/providers/weather/regions'
import { removeScenario as removeScenarioOnServer } from '@/server/demo'
import { deleteWeatherEvent, getWeatherWeek, saveWeatherEvent } from '@/server/weather-editor'
import { announceDemoChanged, onDemoChanged } from './demo-events'
import { errorMessage } from './error-message'
import { londonDateOf } from './format-time'

const DEFAULT_REGION: RegionId = 'london'

export interface WeatherWeekControls {
  regionId: RegionId
  /** The shown Monday; null until the simulated now is known. */
  weekStart: string | null
  view: WeatherWeekView | null
  busy: boolean
  error: string | null
  selectRegion: (regionId: string) => void
  showWeek: (weekStart: string) => void
  /** The week containing the simulated now. */
  showNowWeek: () => void
  /** Resolves true when saved. */
  save: (input: CustomWeatherInput) => Promise<boolean>
  remove: (eventId: string) => Promise<boolean>
  /** Takes a versioned scenario off the calendar until the next reset. */
  removeScenario: (scenarioId: string) => Promise<boolean>
}

export function useWeatherWeek(now: string | null): WeatherWeekControls {
  const [regionId, setRegionId] = useState<RegionId>(DEFAULT_REGION)
  const [weekStart, setWeekStart] = useState<string | null>(null)
  const [view, setView] = useState<WeatherWeekView | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /**
   * Only the newest request may set the view: a slow old week must not win, and neither may a
   * load that started before an optimistic edit (it would snap the moved block back).
   */
  const latestRequest = useRef(0)
  const announcingOwnChange = useRef(false)

  const nowWeek = now === null ? null : weekStartOf(londonDateOf(now))
  useEffect(() => {
    if (weekStart === null && nowWeek !== null) setWeekStart(nowWeek)
  }, [weekStart, nowWeek])

  const load = useCallback(async () => {
    if (weekStart === null) return
    const request = ++latestRequest.current
    try {
      const fresh = await getWeatherWeek({ data: { regionId, weekStart } })
      if (request === latestRequest.current) setView(fresh)
    } catch (loadError) {
      setError(errorMessage(loadError))
    }
  }, [regionId, weekStart])

  useEffect(() => {
    void load()
  }, [load])
  useEffect(
    () =>
      onDemoChanged(() => {
        if (!announcingOwnChange.current) void load()
      }),
    [load],
  )

  async function change(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await action()
      await load()
      announcingOwnChange.current = true
      announceDemoChanged()
      announcingOwnChange.current = false
      return true
    } catch (actionError) {
      setError(errorMessage(actionError))
      await load()
      return false
    } finally {
      setBusy(false)
    }
  }

  return {
    regionId,
    weekStart,
    view,
    busy,
    error,
    selectRegion: (id) => setRegionId(isRegionId(id) ? id : DEFAULT_REGION),
    showWeek: setWeekStart,
    showNowWeek: () => setWeekStart(nowWeek),
    save: (input) => {
      latestRequest.current++
      setView((current) => current && withEventMoved(current, input))
      return change(() => saveWeatherEvent({ data: { ...input, regionId } }))
    },
    remove: (eventId) => change(() => deleteWeatherEvent({ data: { id: eventId } })),
    removeScenario: (scenarioId) => change(() => removeScenarioOnServer({ data: { scenarioId } })),
  }
}

/** Shows a moved or resized event at its new place while the save is on its way. */
function withEventMoved(view: WeatherWeekView, input: CustomWeatherInput): WeatherWeekView {
  if (input.id === undefined) return view
  const events = view.events.map((event) =>
    event.id === input.id ? { ...event, from: input.from, to: input.to, set: input.set } : event,
  )
  return { ...view, events }
}
