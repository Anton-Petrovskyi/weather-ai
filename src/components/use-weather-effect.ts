// The event popover's live "Effect on your routines": asks the server what the draft would do to
// the routines, about 300 ms after the last edit, and again after any demo change (clock moved,
// weather saved). Only the newest request may set the result, so a slow old answer never wins.
// A null draft (fields that don't parse yet) clears it.
import { useEffect, useRef, useState } from 'react'
import type { EffectDraft, WeatherEffectPreview } from '@/lib/weather-editor-types'
import { previewWeatherEffect } from '@/server/weather-editor'
import { onDemoChanged } from './demo-events'
import { errorMessage } from './error-message'

const DEBOUNCE_MS = 300

export type WeatherEffectState =
  | { status: 'loading' }
  | { status: 'ready'; preview: WeatherEffectPreview }
  | { status: 'error'; message: string }

export function useWeatherEffect(draft: EffectDraft | null): WeatherEffectState | null {
  const [state, setState] = useState<WeatherEffectState | null>(null)
  const [demoVersion, setDemoVersion] = useState(0)
  const latestRequest = useRef(0)
  const draftKey = draft === null ? null : JSON.stringify(draft)
  const draftRef = useRef(draft)
  draftRef.current = draft

  useEffect(() => onDemoChanged(() => setDemoVersion((version) => version + 1)), [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: draftKey and demoVersion are the triggers; the draft itself is read from the ref.
  useEffect(() => {
    const request = ++latestRequest.current
    const current = draftRef.current
    if (current === null) {
      setState(null)
      return
    }
    setState((previous) => previous ?? { status: 'loading' })
    const timer = setTimeout(async () => {
      const next = await fetchPreview(current)
      if (request === latestRequest.current) setState(next)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [draftKey, demoVersion])

  return state
}

async function fetchPreview(draft: EffectDraft): Promise<WeatherEffectState> {
  try {
    return { status: 'ready', preview: await previewWeatherEffect({ data: draft }) }
  } catch (error) {
    return { status: 'error', message: errorMessage(error) }
  }
}
