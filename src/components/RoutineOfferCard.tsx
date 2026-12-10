// "Is this a regular thing?" under an activity answer. Soft: a muted footer with [Set it up]
// (opens the card), "Not now" and "Don't ask about cycling". Strong (asked on two days): the
// card is open from the start under "You've asked about …". The card: day chips, a quarter-hour
// time, the length, and the place(s) from the user's own and public places (live, so a place
// added in the chat appears). Once answered it shows the outcome, like the other cards.
import { useState } from 'react'
import type { PendingActionView } from '@/chat/types'
import type { Weekday } from '@/core/intent/schema'
import type { ActionChoice } from '@/lib/action-choices'
import { buttonLabels, outcomeLabel } from '@/lib/action-labels'
import type { PlaceView } from '@/lib/proactive-types'
import {
  DAY_ORDER,
  initialOfferForm,
  MAX_DURATION_MIN,
  MIN_DURATION_MIN,
  type OfferForm,
  toggleDay,
  watchProblem,
} from './offer-form'
import { usePlaces } from './use-places'

const QUARTER_HOUR_SECONDS = 900
const LINK_CLASS = 'text-xs text-slate-500 underline hover:text-slate-700 disabled:opacity-50'
const FIELD_CLASS = 'rounded border border-slate-300 px-1.5 py-0.5 text-xs'

type OfferView = Extract<PendingActionView, { type: 'suggest_routine' }>

interface RoutineOfferCardProps {
  action: OfferView
  onRespond: (choice: ActionChoice) => Promise<void>
  onWatch: (form: OfferForm) => Promise<void>
}

export function RoutineOfferCard({ action, onRespond, onWatch }: RoutineOfferCardProps) {
  const { offer } = action
  const [open, setOpen] = useState(offer.strength === 'strong')
  const [busy, setBusy] = useState(false)
  const labels = buttonLabels(action)
  if (action.status !== 'pending') {
    return <p className="mt-2 text-xs text-slate-500">{outcomeLabel(action)}</p>
  }

  async function run(task: () => Promise<void>) {
    setBusy(true)
    await task()
    setBusy(false)
  }

  return (
    <div className="mt-2 border-t border-slate-100 pt-2">
      {offer.invitation !== null && <p className="text-xs text-slate-500">{offer.invitation}</p>}
      {offer.header !== null && <p className="text-sm text-slate-800">{offer.header}</p>}
      {open ? (
        <OfferFields action={action} busy={busy} onWatch={(form) => run(() => onWatch(form))} />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(true)}
          className="mt-1 rounded-md bg-sky-700 px-3 py-1 text-xs font-medium text-white"
        >
          Set it up
        </button>
      )}
      <div className="mt-1 flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => onRespond('decline'))}
          className={LINK_CLASS}
        >
          {labels.decline}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => onRespond('alternative'))}
          className={LINK_CLASS}
        >
          {labels.alternative}
        </button>
      </div>
    </div>
  )
}

interface OfferFieldsProps {
  action: OfferView
  busy: boolean
  onWatch: (form: OfferForm) => Promise<void>
}

function OfferFields({ action, busy, onWatch }: OfferFieldsProps) {
  const { offer } = action
  const [form, setForm] = useState(() => initialOfferForm(offer))
  const { places } = usePlaces()
  const choices = [...places.own, ...places.public]
  const problem = watchProblem(form)
  return (
    <div className="mt-2 flex flex-col gap-2 text-xs text-slate-700">
      {offer.newActivity !== null && <p>New activity: {offer.newActivity.name}</p>}
      <p>Want me to keep an eye on it? I'll only message you if rain is likely.</p>
      <DayChips days={form.days} onToggle={(day) => setForm(toggleDay(form, day))} />
      <div className="flex flex-wrap items-center gap-2">
        <label>
          Time{' '}
          <input
            type="time"
            step={QUARTER_HOUR_SECONDS}
            value={form.time}
            onChange={(event) => setForm({ ...form, time: event.target.value })}
            className={FIELD_CLASS}
          />
        </label>
        <label>
          For{' '}
          <input
            type="number"
            min={MIN_DURATION_MIN}
            max={MAX_DURATION_MIN}
            step={MIN_DURATION_MIN}
            value={form.durationMin}
            onChange={(event) => setForm({ ...form, durationMin: Number(event.target.value) })}
            className={`${FIELD_CLASS} w-16`}
          />{' '}
          min
        </label>
      </div>
      <PlaceFields form={form} places={choices} onChange={setForm} />
      {offer.placeHint !== null && form.startPlaceId === '' && (
        <p className="text-amber-700">{offer.placeHint}</p>
      )}
      <div>
        <button
          type="button"
          disabled={busy || problem !== null}
          title={problem ?? undefined}
          onClick={() => void onWatch(form)}
          className="rounded-md bg-sky-700 px-3 py-1 font-medium text-white disabled:opacity-50"
        >
          {buttonLabels(action).accept}
        </button>
      </div>
    </div>
  )
}

function DayChips({ days, onToggle }: { days: Weekday[]; onToggle: (day: Weekday) => void }) {
  return (
    <fieldset className="flex flex-wrap gap-1">
      <legend className="sr-only">Days</legend>
      {DAY_ORDER.map((day) => {
        const chosen = days.includes(day)
        return (
          <button
            key={day}
            type="button"
            aria-pressed={chosen}
            onClick={() => onToggle(day)}
            className={`rounded-full border px-2 py-0.5 ${chosen ? 'border-sky-700 bg-sky-50 text-sky-800' : 'border-slate-300 text-slate-500'}`}
          >
            {day.charAt(0).toUpperCase() + day.slice(1)}
            {chosen ? '✓' : ''}
          </button>
        )
      })}
    </fieldset>
  )
}

interface PlaceFieldsProps {
  form: OfferForm
  places: PlaceView[]
  onChange: (form: OfferForm) => void
}

/** "From [Work ▾] → To [Home ▾]" for a trip, "At [place ▾]" for one place. */
function PlaceFields({ form, places, onChange }: PlaceFieldsProps) {
  const start = (label: string) => (
    <PlaceSelect
      label={label}
      value={form.startPlaceId}
      places={places}
      onChange={(startPlaceId) => onChange({ ...form, startPlaceId })}
    />
  )
  const { endPlaceId } = form
  if (endPlaceId === null) return start('At')
  return (
    <div className="flex flex-wrap items-center gap-1">
      {start('From')}
      <span aria-hidden="true">→</span>
      <PlaceSelect
        label="To"
        value={endPlaceId}
        places={places}
        onChange={(placeId) => onChange({ ...form, endPlaceId: placeId })}
      />
    </div>
  )
}

interface PlaceSelectProps {
  label: string
  value: string
  places: PlaceView[]
  onChange: (placeId: string) => void
}

function PlaceSelect({ label, value, places, onChange }: PlaceSelectProps) {
  return (
    <label>
      {label}{' '}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD_CLASS}
      >
        {value === '' && <option value="">Choose a place…</option>}
        {places.map((place) => (
          <option key={place.id} value={place.id}>
            {place.kind === 'Home' || place.kind === 'Work'
              ? `${place.kind} (${place.label})`
              : place.label}
          </option>
        ))}
      </select>
    </label>
  )
}
