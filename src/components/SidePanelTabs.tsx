// One card with underline tabs (Today | My routines | My places) for the right column. Every
// panel stays mounted and inactive ones are only `hidden`, so polling and half-filled forms
// survive a tab switch. Accessible tabs: tablist/tab/tabpanel, and the arrow keys (Home/End too)
// move between tabs.
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react'

export interface SideTab {
  id: string
  /** Short name, also the tabpanel's accessible name: "Today". */
  label: string
  /** Shown after the label ("Today 1"); null while unknown. */
  count: number | null
  content: ReactNode
}

const NEXT_KEYS = ['ArrowRight', 'ArrowDown']
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp']

/** The tab a key moves to (wrapping around), or null for keys that don't move. */
export function tabIndexAfterKey(current: number, key: string, tabCount: number): number | null {
  if (NEXT_KEYS.includes(key)) return (current + 1) % tabCount
  if (PREVIOUS_KEYS.includes(key)) return (current - 1 + tabCount) % tabCount
  if (key === 'Home') return 0
  if (key === 'End') return tabCount - 1
  return null
}

export function SidePanelTabs({ tabs, label }: { tabs: SideTab[]; label: string }) {
  const [selected, setSelected] = useState(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(event: KeyboardEvent) {
    const next = tabIndexAfterKey(selected, event.key, tabs.length)
    if (next === null) return
    event.preventDefault()
    setSelected(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <section
      aria-label={label}
      className="flex flex-col rounded-lg border border-slate-200 bg-white shadow-sm"
    >
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex border-b border-slate-200 px-2"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            id={`side-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={index === selected}
            aria-controls={`side-panel-${tab.id}`}
            tabIndex={index === selected ? 0 : -1}
            onClick={() => setSelected(index)}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm ${index === selected ? 'border-blue-600 font-semibold text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {tab.label}
            {tab.count !== null && (
              <span
                className={`rounded-full px-1.5 text-xs ${index === selected ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'}`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          id={`side-panel-${tab.id}`}
          role="tabpanel"
          aria-label={tab.label}
          hidden={index !== selected}
          className="p-4"
        >
          {tab.content}
        </div>
      ))}
    </section>
  )
}
