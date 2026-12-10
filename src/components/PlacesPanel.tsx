// "My places" tab of the side panel: the demo user's home, work and saved places (other names,
// postcode and forecast region, which routines use them), the public places in a collapsed list,
// a form to save a new place at a known postcode, and × to delete a saved place (home and work
// stay). The tab label shows the own-place count, reported through onCountChange.
import { type FormEvent, useEffect, useState } from 'react'
import type { PlaceView, PostcodeOption } from '@/lib/proactive-types'
import { PRIMARY_SMALL_BUTTON_CLASS, SMALL_BUTTON_CLASS } from './button-styles'
import { type PlacesState, usePlaces } from './use-places'

/** Matches MAX_PLACE_NAME_LENGTH in core/places/new-place.ts (the server checks it too). */
const MAX_NAME_LENGTH = 40
const CHAT_HINT = 'Or tell the chat, e.g. "my gym is at SE1".'
const FIELD_CLASS =
  'rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 disabled:opacity-50'

/** onCountChange gets the number of the user's own places, for the tab label. */
export function PlacesPanel({ onCountChange }: { onCountChange: (count: number) => void }) {
  const state = usePlaces()
  const count = state.places.own.length
  useEffect(() => {
    onCountChange(count)
  }, [count, onCountChange])

  function confirmDelete(place: PlaceView) {
    if (window.confirm(`Delete place "${place.label}"?`)) void state.remove(place.id)
  }

  return (
    <div className="flex flex-col">
      {state.error !== null && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {state.error}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {state.places.own.map((place) => (
          <PlaceRow
            key={place.id}
            place={place}
            busy={state.busy}
            onDelete={() => confirmDelete(place)}
          />
        ))}
      </ul>
      <AddPlaceForm state={state} />
      <PublicPlaces places={state.places.public} />
    </div>
  )
}

interface PlaceRowProps {
  place: PlaceView
  busy: boolean
  onDelete: () => void
}

function PlaceRow({ place, busy, onDelete }: PlaceRowProps) {
  return (
    <li className="rounded-md border border-slate-200 p-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-900">
          {place.label}
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {place.kind}
          </span>
        </p>
        {place.deletable && (
          <button
            type="button"
            className={SMALL_BUTTON_CLASS}
            aria-label={`Delete ${place.label}`}
            title="Delete place"
            disabled={busy}
            onClick={onDelete}
          >
            ×
          </button>
        )}
      </div>
      <PlaceDetails place={place} />
    </li>
  )
}

function PlaceDetails({ place }: { place: PlaceView }) {
  return (
    <>
      {place.aliases !== null && (
        <p className="mt-0.5 text-xs text-slate-700">Also: {place.aliases}</p>
      )}
      <p className="text-xs text-slate-600">{place.location}</p>
      <p className="mt-0.5 text-xs text-slate-500">{place.usage}</p>
    </>
  )
}

function AddPlaceForm({ state }: { state: PlacesState }) {
  const [name, setName] = useState('')
  const [postcode, setPostcode] = useState('')
  const chosenPostcode = postcode || (state.places.postcodes[0]?.code ?? '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (await state.add(name, chosenPostcode)) setName('')
  }

  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2"
      onSubmit={(event) => void submit(event)}
    >
      <input
        aria-label="Place name"
        placeholder="Name, e.g. Gym"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        disabled={state.busy}
        onChange={(event) => setName(event.target.value)}
        className={`${FIELD_CLASS} min-w-0 flex-1`}
      />
      <PostcodeSelect
        options={state.places.postcodes}
        value={chosenPostcode}
        disabled={state.busy}
        onChange={setPostcode}
      />
      <button type="submit" className={PRIMARY_SMALL_BUTTON_CLASS} disabled={state.busy}>
        Add
      </button>
      <p className="w-full text-xs text-slate-500">{CHAT_HINT}</p>
    </form>
  )
}

interface PostcodeSelectProps {
  options: PostcodeOption[]
  value: string
  disabled: boolean
  onChange: (code: string) => void
}

function PostcodeSelect({ options, value, disabled, onChange }: PostcodeSelectProps) {
  return (
    <select
      aria-label="Postcode"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={FIELD_CLASS}
    >
      {options.map((option) => (
        <option key={option.code} value={option.code}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

function PublicPlaces({ places }: { places: PlaceView[] }) {
  if (places.length === 0) return null
  return (
    <details className="mt-3 text-slate-500">
      <summary className="cursor-pointer text-xs">Public places ({places.length})</summary>
      <ul className="mt-2 flex flex-col gap-1.5">
        {places.map((place) => (
          <li key={place.id} className="rounded-md bg-slate-50 p-2 text-xs">
            <p className="font-medium text-slate-600">{place.label}</p>
            {place.aliases !== null && <p>Also: {place.aliases}</p>}
            <p>{place.location}</p>
          </li>
        ))}
      </ul>
    </details>
  )
}
