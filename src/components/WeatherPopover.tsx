// The weather editor's side popover shell: on wide screens it floats over the calendar's right
// edge, on narrow ones it sits below the grid. Escape closes it. The event form and the
// scenario details both render inside it.
import { type ReactNode, useEffect } from 'react'

export function useCloseOnEscape(onClose: () => void): void {
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
}

export function WeatherPopover({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside
      aria-label={title}
      className="flex w-full flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-lg lg:absolute lg:top-12 lg:right-2 lg:z-40 lg:w-72"
    >
      <h3 className="truncate text-sm font-semibold text-slate-900">{title}</h3>
      {children}
    </aside>
  )
}
