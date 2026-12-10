// The quick-reply chips under a notification in the chat. Each one is sent as the user's own
// message, and the chat reads it in the notification's context (src/chat/ground-trip.ts).
// A ride is something you leave for; any other routine is something you go to.
import { isJourney } from './templates'

export const HOURLY_FORECAST_REPLY = 'Show the hourly forecast'
const LEAVE_EARLIER_REPLY = 'What if I leave earlier?'
const GO_EARLIER_REPLY = 'What if I go earlier?'

export function quickRepliesFor(activityId: string): string[] {
  const earlier = isJourney(activityId) ? LEAVE_EARLIER_REPLY : GO_EARLIER_REPLY
  return [earlier, HOURLY_FORECAST_REPLY]
}
