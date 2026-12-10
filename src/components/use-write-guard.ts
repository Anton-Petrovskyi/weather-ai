// Keeps polls from undoing optimistic updates. Every write (send, Yes/No, rating) runs through
// `run`; a poll takes a ticket before it fetches and applies its result only if no write is in
// flight and none started or finished meanwhile. A dropped poll is harmless: the next one comes.
import { useMemo, useRef } from 'react'

export interface WriteGuard {
  /** Call before a poll's fetch. */
  ticket: () => number
  /** True if the poll that took `ticket` may apply its result. */
  isCurrent: (ticket: number) => boolean
  run: <T>(write: () => Promise<T>) => Promise<T>
}

export function useWriteGuard(): WriteGuard {
  const inFlight = useRef(0)
  const version = useRef(0)
  return useMemo<WriteGuard>(
    () => ({
      ticket: () => version.current,
      isCurrent: (ticket) => inFlight.current === 0 && version.current === ticket,
      run: async (write) => {
        inFlight.current += 1
        version.current += 1
        try {
          return await write()
        } finally {
          inFlight.current -= 1
          version.current += 1
        }
      },
    }),
    [],
  )
}
