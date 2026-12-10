// "Your routines" panel server functions for the demo user: list routines, pause/resume one and
// delete one for good. Another user's or an unknown id is refused with an error.
// Input schemas sit inside .validator() so the client build drops them (and zod).
// Thin handlers: the logic lives in src/engine/routines.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { toIsoString } from '@/core/time/local-time'
import { DEMO_USER_ID } from '@/db/seed'
import { deleteUserRoutine, listRoutineViews, setUserRoutineActive } from '@/engine/routines'
import type { RoutineView } from '@/lib/proactive-types'
import { getProactiveDeps } from './deps'

export const getRoutines = createServerFn({ method: 'GET' }).handler(
  async (): Promise<RoutineView[]> => {
    const { routines, demo } = getProactiveDeps()
    return listRoutineViews(routines, DEMO_USER_ID, toIsoString(demo.clock.now()))
  },
)

export const setRoutineActive = createServerFn({ method: 'POST' })
  .validator(z.object({ routineId: z.string().min(1), active: z.boolean() }))
  .handler(async ({ data }): Promise<void> => {
    setUserRoutineActive(getProactiveDeps().routines, DEMO_USER_ID, data.routineId, data.active)
  })

export const deleteRoutine = createServerFn({ method: 'POST' })
  .validator(z.object({ routineId: z.string().min(1) }))
  .handler(async ({ data }): Promise<void> => {
    deleteUserRoutine(getProactiveDeps().routines, DEMO_USER_ID, data.routineId)
  })
