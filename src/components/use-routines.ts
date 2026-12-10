// Routines for the RoutinesPanel: loads getRoutines on mount and after every demo change (clock
// moved, routine accepted in chat, reset), and pauses/resumes or deletes one. A successful change
// is announced as a demo change, so this list, the Today card and the demo state all refetch.
import { useCallback, useEffect, useState } from 'react'
import type { RoutineView } from '@/lib/proactive-types'
import { deleteRoutine, getRoutines, setRoutineActive } from '@/server/routines'
import { announceDemoChanged, onDemoChanged } from './demo-events'
import { errorMessage } from './error-message'

export interface RoutinesState {
  routines: RoutineView[]
  /** The routine a change is on its way for; its buttons are disabled. */
  pendingId: string | null
  error: string | null
  setActive: (routineId: string, active: boolean) => Promise<void>
  remove: (routineId: string) => Promise<void>
}

export function useRoutines(): RoutinesState {
  const [routines, setRoutines] = useState<RoutineView[]>([])
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    getRoutines()
      .then((list) => {
        setRoutines(list)
        setError(null)
      })
      .catch((loadError: unknown) => setError(errorMessage(loadError)))
  }, [])

  useEffect(load, [load])
  useEffect(() => onDemoChanged(load), [load])

  async function change(routineId: string, action: () => Promise<void>) {
    setPendingId(routineId)
    setError(null)
    try {
      await action()
      announceDemoChanged()
    } catch (changeError) {
      setError(errorMessage(changeError))
    } finally {
      setPendingId(null)
    }
  }

  return {
    routines,
    pendingId,
    error,
    setActive: (routineId, active) =>
      change(routineId, () => setRoutineActive({ data: { routineId, active } })),
    remove: (routineId) => change(routineId, () => deleteRoutine({ data: { routineId } })),
  }
}
