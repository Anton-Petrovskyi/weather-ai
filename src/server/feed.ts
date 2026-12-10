// Notification feed server function: returns delivered notifications for the demo user.
// Placeholder until the engine writes notifications.
import { createServerFn } from '@tanstack/react-start'

export interface FeedItem {
  id: string
  kind: 'warn' | 'update' | 'all_clear'
  body: string
  /** ISO 8601. */
  createdAt: string
}

export const getFeed = createServerFn({ method: 'GET' }).handler(async (): Promise<FeedItem[]> => {
  return []
})
