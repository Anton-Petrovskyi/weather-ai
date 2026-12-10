// Calls `load` now and every `intervalMs` while the tab is visible, and again when the tab
// becomes visible: how the chat picks up notifications delivered by the CLOCK=system scheduler.
import { useEffect } from 'react'

export function usePolling(load: () => Promise<void>, intervalMs: number): void {
  useEffect(() => {
    void load()
    const timer = window.setInterval(() => {
      if (!document.hidden) void load()
    }, intervalMs)
    const reloadWhenVisible = () => {
      if (!document.hidden) void load()
    }
    document.addEventListener('visibilitychange', reloadWhenVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', reloadWhenVisible)
    }
  }, [load, intervalMs])
}
