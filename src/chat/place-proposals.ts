// "my gym is at SE1": offers to save a place the user named by postcode. The postcode must be in
// the local map (no geocoding) and the name must not clash with one the user already uses.
// Nothing is written here; the place is inserted only after a Yes (actions.ts), which checks
// the name again in case the same place was saved meanwhile (another card, the places panel).
import { PLACE_NEEDS_DETAILS_REPLY, renderPlaceConfirmation } from '@/core/answer/reply-templates'
import type { Intent } from '@/core/intent/schema'
import { checkNewPlace, describeNewPlaceProblem, type NewPlaceSpec } from '@/core/places/new-place'
import type { KnownPlace } from '@/core/places/types'
import type { Conversation } from './conversation'
import { plainReply, type ReplyDraft } from './reply-draft'
import type { ChatDeps, PendingAction } from './types'

export function proposePlace(
  deps: ChatDeps,
  conversation: Conversation,
  intent: Intent,
): ReplyDraft {
  if (intent.place === null) {
    return plainReply('clarification', PLACE_NEEDS_DETAILS_REPLY, 'place:needs_details')
  }
  const own = ownPlaces(conversation.context.places)
  const check = checkNewPlace(intent.place, own, deps.postcodes)
  if (check.status !== 'ok') {
    return plainReply('clarification', describeNewPlaceProblem(check), `place:${check.status}`)
  }
  const { place } = check
  const text = renderPlaceConfirmation(place.label, place.postcode, place.area)
  const action: PendingAction = { type: 'save_place', status: 'pending', place }
  return { ...plainReply('confirm_place', text, 'confirm_place'), action }
}

/** Why a Yes can no longer save this place (its name is taken now), or null if it can. */
export function savePlaceRefusal(
  deps: ChatDeps,
  userId: string,
  place: NewPlaceSpec,
): string | null {
  const own = ownPlaces(deps.repo.loadUserContext(userId).places)
  const check = checkNewPlace({ name: place.label, postcode: place.postcode }, own, deps.postcodes)
  return check.status === 'ok' ? null : describeNewPlaceProblem(check)
}

/** Home, work and saved places: public ones may share a name with a new place. */
function ownPlaces(places: readonly KnownPlace[]): KnownPlace[] {
  return places.filter((place) => place.kind !== 'public')
}
