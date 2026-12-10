// The "Weather editor" section below the main grid: region tabs (with a count of the weather
// changes in each), week navigation, the legend and the week calendar where the user draws
// custom weather (drag to create, move, resize in 15-minute steps) next to its popover. Reset
// fills the calendar with default weather; the Demo panel's "Clear weather" empties it, and with
// none every hour is sunny.
// Every save, delete or removal ticks on the server, so the assistant reacts at once.
import { useState } from 'react'
import type { SlotRange } from '@/lib/grid-drag'
import type { RegionTab, WeatherWeekView, WeekEvent } from '@/lib/weather-editor-types'
import { addDays, DAYS_PER_WEEK, localDateTimeAtSlot, weekLabel } from '@/lib/week-calendar'
import type { RegionId } from '@/providers/weather/regions'
import { SMALL_BUTTON_CLASS } from './button-styles'
import { currentTarget, type EditorTarget, type FormTarget, targetKey } from './editor-target'
import { regionBadgeTitle } from './scenario-text'
import { useWeatherWeek, type WeatherWeekControls } from './use-weather-week'
import { type EventDraft, WeatherEventForm } from './WeatherEventForm'
import { WeatherLegend } from './WeatherLegend'
import { WeatherScenarioPanel } from './WeatherScenarioPanel'
import { WeatherWeekGrid } from './WeatherWeekGrid'
import { overlapNotes, regionTabLabel } from './weather-editor-text'
import { slotRangeOf } from './weather-grid-layout'

const TICK_HINT =
  'Saving applies the change at once: the assistant re-checks your routines (see Last check under the clock).'
const SUNNY_WEEK_NOTE = 'No weather events: sunny all week.'

export function WeatherEditor({ now }: { now: string | null }) {
  const week = useWeatherWeek(now)
  const [openTarget, setTarget] = useState<EditorTarget | null>(null)
  const view = week.view
  // Re-read after every refetch: the popover shows what was saved, and closes when it is gone.
  const target = view === null ? openTarget : currentTarget(openTarget, view)

  async function save(draft: EventDraft) {
    if (await week.save({ ...draft, regionId: week.regionId })) setTarget(null)
  }

  async function remove(eventId: string) {
    if (await week.remove(eventId)) setTarget(null)
  }

  async function removeScenario(scenarioId: string) {
    if (await week.removeScenario(scenarioId)) setTarget(null)
  }

  function moveEvent(event: WeekEvent, range: SlotRange) {
    if (view === null) return
    const from = localDateTimeAtSlot(view.weekStart, range.start)
    const to = localDateTimeAtSlot(view.weekStart, range.end)
    void week.save({ id: event.id, regionId: week.regionId, from, to, set: event.set })
  }

  function createAt(range: SlotRange) {
    if (view === null) return
    const toLocal = (slotIndex: number) => localDateTimeAtSlot(view.weekStart, slotIndex)
    setTarget({ mode: 'new', from: toLocal(range.start), to: toLocal(range.end) })
  }

  return (
    <section
      aria-labelledby="weather-editor-heading"
      className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <EditorHeader week={week} onNavigate={() => setTarget(null)} />
      <WeatherLegend />
      <p className="text-xs text-slate-500">{TICK_HINT}</p>
      {view !== null && isSunnyWeek(view) && (
        <p className="text-sm font-medium text-amber-800">☀️ {SUNNY_WEEK_NOTE}</p>
      )}
      {week.error !== null && (
        <p role="alert" className="text-xs text-red-700">
          {week.error}
        </p>
      )}
      {view === null ? (
        <p className="text-sm text-slate-500">Loading the week…</p>
      ) : (
        <div className="relative flex flex-col gap-3">
          <div className="min-w-0 flex-1">
            <WeatherWeekGrid
              view={view}
              selectedEventId={target?.mode === 'event' ? target.event.id : null}
              draft={target?.mode === 'new' ? slotRangeOf(view.weekStart, target) : null}
              onCreate={createAt}
              onEventChange={moveEvent}
              onOpenEvent={(event) => setTarget({ mode: 'event', event })}
              onOpenScenario={(scenarioId) => setTarget({ mode: 'scenario', scenarioId })}
              onRemoveScenario={(scenarioId) => void removeScenario(scenarioId)}
            />
          </div>
          {target?.mode === 'scenario' && (
            <ScenarioPopover
              view={view}
              scenarioId={target.scenarioId}
              busy={week.busy}
              onRemove={(scenarioId) => void removeScenario(scenarioId)}
              onClose={() => setTarget(null)}
            />
          )}
          {target !== null && target.mode !== 'scenario' && (
            <EventPopover
              view={view}
              target={target}
              regionId={week.regionId}
              busy={week.busy}
              onSave={(draft) => void save(draft)}
              onDelete={(eventId) => void remove(eventId)}
              onClose={() => setTarget(null)}
            />
          )}
        </div>
      )}
    </section>
  )
}

/** True when nothing changes the fair-weather baseline in the shown week and region. */
function isSunnyWeek(view: WeatherWeekView): boolean {
  return view.events.length === 0 && view.upcoming.length === 0 && view.scenarios.length === 0
}

interface ScenarioPopoverProps {
  view: WeatherWeekView
  scenarioId: string
  busy: boolean
  onRemove: (scenarioId: string) => void
  onClose: () => void
}

function ScenarioPopover({ view, scenarioId, ...actions }: ScenarioPopoverProps) {
  const scenario = view.scenarios.find((candidate) => candidate.id === scenarioId)
  if (scenario === undefined) return null
  return <WeatherScenarioPanel key={scenarioId} scenario={scenario} {...actions} />
}

interface EventPopoverProps {
  view: WeatherWeekView
  target: FormTarget
  regionId: RegionId
  busy: boolean
  onSave: (draft: EventDraft) => void
  onDelete: (eventId: string) => void
  onClose: () => void
}

function EventPopover({ view, target, ...actions }: EventPopoverProps) {
  return (
    <WeatherEventForm
      key={targetKey(target)}
      target={target}
      overlapNotes={target.mode === 'event' ? overlapNotes(target.event, view.events) : []}
      {...actions}
    />
  )
}

interface EditorHeaderProps {
  week: WeatherWeekControls
  /** The view changes: an open popover would point at the old week. */
  onNavigate: () => void
}

function EditorHeader({ week, onNavigate }: EditorHeaderProps) {
  const { weekStart } = week
  function go(action: () => void) {
    onNavigate()
    action()
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="weather-editor-heading" className="text-lg font-semibold text-slate-900">
          Weather editor
        </h2>
        <p className="text-xs text-slate-500">
          Sunny unless a block says otherwise. Drag on empty space to add weather; drag a block to
          move it, its edges to resize (15-minute steps). 🔒 scenario blocks change with the
          forecast: click their 📋 chip for the versions.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <RegionTabs
          tabs={week.view?.regions ?? []}
          selected={week.regionId}
          onSelect={(id) => go(() => week.selectRegion(id))}
        />
        {weekStart !== null && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous week"
              className={SMALL_BUTTON_CLASS}
              onClick={() => go(() => week.showWeek(addDays(weekStart, -DAYS_PER_WEEK)))}
            >
              ◀
            </button>
            <span className="min-w-28 text-center text-sm font-medium text-slate-800">
              {weekLabel(weekStart)}
            </span>
            <button
              type="button"
              aria-label="Next week"
              className={SMALL_BUTTON_CLASS}
              onClick={() => go(() => week.showWeek(addDays(weekStart, DAYS_PER_WEEK)))}
            >
              ▶
            </button>
            <button
              type="button"
              className={SMALL_BUTTON_CLASS}
              onClick={() => go(week.showNowWeek)}
            >
              Today
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

interface RegionTabsProps {
  tabs: RegionTab[]
  selected: string
  onSelect: (regionId: string) => void
}

function RegionTabs({ tabs, selected, onSelect }: RegionTabsProps) {
  return (
    <fieldset className="flex flex-wrap rounded-md bg-slate-100 p-0.5">
      <legend className="sr-only">Region</legend>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={tab.id === selected}
          onClick={() => onSelect(tab.id)}
          className={`rounded px-2.5 py-1 text-xs ${tab.id === selected ? 'bg-white font-semibold text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {regionTabLabel(tab)}
          {tab.changeCount > 0 && (
            <span
              title={regionBadgeTitle(tab.changeCount)}
              className="ml-1 rounded-full bg-slate-300 px-1.5 text-[10px] font-semibold text-slate-800"
            >
              {tab.changeCount}
            </span>
          )}
        </button>
      ))}
    </fieldset>
  )
}
