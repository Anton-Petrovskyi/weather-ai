// The weather editor's event popover (inside WeatherPopover). For a custom event (or one just
// drawn): preset chips, number fields (empty = keep the forecast's value), the From/To times on
// quarter hours and Save / Delete / Cancel; for a read-only block: where it comes from and its
// numbers. Overlaps say which block wins. Both show the live "Effect on your routines" (what
// the event would do to each routine's alerts, before saving) and the editable form hints when a
// rain chance has no rain amount that counts.
import { type FormEvent, type RefObject, useEffect, useRef, useState } from 'react'
import {
  CUSTOM_WEATHER_FIELDS,
  type CustomWeatherFields,
  customWeatherProblem,
} from '@/lib/custom-weather'
import {
  type EventFormValues,
  FIELD_INPUT_LABELS,
  fieldsFromForm,
  formValuesOf,
  type ParsedForm,
} from '@/lib/event-form'
import type { EffectDraft, WeekEvent } from '@/lib/weather-editor-types'
import { classifyWeather, kindTitle, WEATHER_KIND_INFO, weatherSummary } from '@/lib/weather-kinds'
import { NEW_EVENT_PRESET_KIND, presetFields, WEATHER_PRESETS } from '@/lib/weather-presets'
import type { RegionId } from '@/providers/weather/regions'
import {
  DANGER_SMALL_BUTTON_CLASS,
  PRIMARY_SMALL_BUTTON_CLASS,
  SMALL_BUTTON_CLASS,
} from './button-styles'
import type { FormTarget } from './editor-target'
import { WeatherEffectList } from './WeatherEffectList'
import { useCloseOnEscape, WeatherPopover } from './WeatherPopover'
import { KIND_STYLES } from './weather-editor-styles'
import { blockSourceLabel, eventSpan, sourceNote } from './weather-editor-text'
import { rainMmHint } from './weather-effect-text'

export interface EventDraft {
  id?: string
  from: string
  to: string
  set: CustomWeatherFields
}

interface WeatherEventFormProps {
  target: FormTarget
  /** The shown region: where the event's weather applies. */
  regionId: RegionId
  /** "Overlaps … ; this event wins" lines. */
  overlapNotes: string[]
  busy: boolean
  onSave: (draft: EventDraft) => void
  onDelete: (eventId: string) => void
  onClose: () => void
}

/** The From/To inputs step by 15 minutes, like the grid. */
const QUARTER_HOUR_SECONDS = 900

const FIELD_CLASS =
  'w-full rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 disabled:opacity-50'

export function WeatherEventForm(props: WeatherEventFormProps) {
  const { target, onClose } = props
  useCloseOnEscape(onClose)

  if (target.mode === 'event' && target.event.source.kind !== 'custom') {
    return (
      <ReadOnlyDetails
        event={target.event}
        regionId={props.regionId}
        overlapNotes={props.overlapNotes}
        onClose={onClose}
      />
    )
  }
  return <EditableForm {...props} />
}

function OverlapList({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null
  return (
    <ul className="flex flex-col gap-0.5 rounded-md bg-amber-50 p-2 text-xs text-amber-900">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  )
}

function ReadOnlyDetails({
  event,
  regionId,
  overlapNotes,
  onClose,
}: {
  event: WeekEvent
  regionId: RegionId
  overlapNotes: string[]
  onClose: () => void
}) {
  const draft: EffectDraft = { regionId, from: event.from, to: event.to, set: {}, locked: true }
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => closeButton.current?.focus(), [])
  return (
    <WeatherPopover title={blockSourceLabel(event.source)}>
      <p className="text-xs font-semibold text-slate-800">
        {kindTitle(classifyWeather(event.set))}
      </p>
      <p className="text-xs text-slate-700">{eventSpan(event.from, event.to)}</p>
      <p className="text-xs text-slate-700">{weatherSummary(event.set)}</p>
      <p className="text-xs text-slate-500">{sourceNote(event.source)}</p>
      <OverlapList notes={overlapNotes} />
      <WeatherEffectList draft={draft} />
      <button
        type="button"
        ref={closeButton}
        onClick={onClose}
        className={`self-start ${SMALL_BUTTON_CLASS}`}
      >
        Close
      </button>
    </WeatherPopover>
  )
}

function initialDraft(target: FormTarget): EventDraft {
  if (target.mode === 'new')
    return { from: target.from, to: target.to, set: presetFields(NEW_EVENT_PRESET_KIND) }
  const { id, from, to, set } = target.event
  return { id, from, to, set }
}

/** The draft to preview; null while a field does not parse or a time is empty. */
function effectDraftOf(
  regionId: RegionId,
  initial: EventDraft,
  span: { from: string; to: string },
  parsed: ParsedForm,
): EffectDraft | null {
  if ('problem' in parsed || span.from === '' || span.to === '') return null
  return { id: initial.id, regionId, ...span, set: parsed.fields }
}

function EditableForm({
  target,
  regionId,
  overlapNotes,
  busy,
  onSave,
  onDelete,
  onClose,
}: WeatherEventFormProps) {
  const initial = initialDraft(target)
  const [values, setValues] = useState<EventFormValues>(formValuesOf(initial.set))
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  const [problem, setProblem] = useState<string | null>(null)
  const firstChip = useRef<HTMLButtonElement>(null)
  useEffect(() => firstChip.current?.focus(), [])

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = fieldsFromForm(values)
    if ('problem' in parsed) return setProblem(parsed.problem)
    const check = customWeatherProblem({ from, to, set: parsed.fields })
    if (check !== null) return setProblem(check)
    setProblem(null)
    onSave({ id: initial.id, from, to, set: parsed.fields })
  }

  const parsed = fieldsFromForm(values)
  const kind = classifyWeather('fields' in parsed ? parsed.fields : {})
  return (
    <WeatherPopover title={initial.id === undefined ? 'New weather' : 'Edit weather'}>
      <p
        className={`rounded-md border-l-4 px-2 py-1 text-xs font-semibold ${KIND_STYLES[kind].block}`}
      >
        {'fields' in parsed ? weatherSummary(parsed.fields) : kindTitle(kind)}
      </p>
      {/* noValidate: our own check explains an off-quarter time better than the browser's. */}
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <PresetChips firstChip={firstChip} onPick={(set) => setValues(formValuesOf(set))} />
        <NumberFields values={values} disabled={busy} onChange={setValues} />
        <TimeFields from={from} to={to} disabled={busy} onFrom={setFrom} onTo={setTo} />
        {problem !== null && (
          <p role="alert" className="text-xs text-red-700">
            {problem}
          </p>
        )}
        <OverlapList notes={overlapNotes} />
        <WeatherEffectList draft={effectDraftOf(regionId, initial, { from, to }, parsed)} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={PRIMARY_SMALL_BUTTON_CLASS}>
            Save
          </button>
          {initial.id !== undefined && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onDelete(initial.id ?? '')}
              className={DANGER_SMALL_BUTTON_CLASS}
            >
              Delete
            </button>
          )}
          <button type="button" onClick={onClose} className={SMALL_BUTTON_CLASS}>
            Cancel
          </button>
        </div>
      </form>
    </WeatherPopover>
  )
}

function PresetChips({
  firstChip,
  onPick,
}: {
  firstChip: RefObject<HTMLButtonElement | null>
  onPick: (set: CustomWeatherFields) => void
}) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-slate-600">Presets</legend>
      <div className="mt-1 flex flex-wrap gap-1">
        {WEATHER_PRESETS.map((preset, index) => (
          <button
            key={preset.kind}
            ref={index === 0 ? firstChip : undefined}
            type="button"
            onClick={() => onPick(presetFields(preset.kind))}
            className={`rounded-full border-l-4 px-2 py-0.5 text-xs hover:brightness-95 ${KIND_STYLES[preset.kind].block}`}
          >
            {WEATHER_KIND_INFO[preset.kind].icon} {preset.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

interface NumberFieldsProps {
  values: EventFormValues
  disabled: boolean
  onChange: (values: EventFormValues) => void
}

function NumberFields({ values, disabled, onChange }: NumberFieldsProps) {
  const hint = rainMmHint(values)
  return (
    <fieldset>
      <legend className="text-xs font-medium text-slate-600">
        Weather (empty = keep the forecast)
      </legend>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {CUSTOM_WEATHER_FIELDS.map((field) => (
          <label key={field} className="flex flex-col gap-0.5 text-[11px] text-slate-600">
            {FIELD_INPUT_LABELS[field]}
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={values[field]}
              disabled={disabled}
              onChange={(event) => onChange({ ...values, [field]: event.target.value })}
              className={FIELD_CLASS}
            />
          </label>
        ))}
      </div>
      {hint !== null && <p className="mt-1 text-[11px] text-amber-800">{hint}</p>}
    </fieldset>
  )
}

interface TimeFieldsProps {
  from: string
  to: string
  disabled: boolean
  onFrom: (value: string) => void
  onTo: (value: string) => void
}

function TimeFields({ from, to, disabled, onFrom, onTo }: TimeFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
      <label className="flex flex-col gap-0.5 text-[11px] text-slate-600">
        From
        <input
          type="datetime-local"
          step={QUARTER_HOUR_SECONDS}
          value={from}
          disabled={disabled}
          onChange={(event) => onFrom(event.target.value)}
          className={FIELD_CLASS}
        />
      </label>
      <label className="flex flex-col gap-0.5 text-[11px] text-slate-600">
        To
        <input
          type="datetime-local"
          step={QUARTER_HOUR_SECONDS}
          value={to}
          disabled={disabled}
          onChange={(event) => onTo(event.target.value)}
          className={FIELD_CLASS}
        />
      </label>
      {from !== '' && to !== '' && (
        <p className="text-[11px] text-slate-500">{eventSpan(from, to)}</p>
      )}
    </div>
  )
}
