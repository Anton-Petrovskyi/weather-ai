// Places for the PlacesPanel: loads getPlaces on mount and after every demo change (a place
// saved in chat, a routine deleted, reset), adds a saved place and deletes one. A successful
// change is announced as a demo change, so the routines panel and the chat stay in step.
import { useCallback, useEffect, useState } from 'react'
import type { PlacesView } from '@/lib/proactive-types'
import { addPlace, deletePlace, getPlaces } from '@/server/places'
import { announceDemoChanged, onDemoChanged } from './demo-events'
import { errorMessage } from './error-message'

const NO_PLACES: PlacesView = { own: [], public: [], postcodes: [] }

export interface PlacesState {
  places: PlacesView
  /** A change is on its way; the form and the × buttons are disabled. */
  busy: boolean
  error: string | null
  /** Resolves true when the place was saved. */
  add: (name: string, postcode: string) => Promise<boolean>
  remove: (placeId: string) => Promise<void>
}

export function usePlaces(): PlacesState {
  const [places, setPlaces] = useState<PlacesView>(NO_PLACES)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    getPlaces()
      .then(setPlaces)
      .catch((loadError: unknown) => setError(errorMessage(loadError)))
  }, [])

  useEffect(load, [load])
  useEffect(() => onDemoChanged(load), [load])

  async function change(action: () => Promise<void>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await action()
      announceDemoChanged()
      return true
    } catch (changeError) {
      setError(errorMessage(changeError))
      return false
    } finally {
      setBusy(false)
    }
  }

  return {
    places,
    busy,
    error,
    add: (name, postcode) => change(() => addPlace({ data: { name, postcode } })),
    remove: async (placeId) => {
      await change(() => deletePlace({ data: { placeId } }))
    },
  }
}
