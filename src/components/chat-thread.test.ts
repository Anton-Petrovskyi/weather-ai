import { describe, expect, it } from 'vitest'
import type { ChatMessageView, NotificationMessageView } from '@/chat/types'
import { isSameThread, ratingOf, withActionStatus, withRating } from './chat-thread'

function aNotification(set: Partial<NotificationMessageView> = {}): NotificationMessageView {
  return {
    role: 'assistant',
    kind: 'notification',
    messageId: 'message-1',
    notificationId: 'notification-1',
    title: 'Rain on your ride home',
    text: 'Rain likely during your 17:00 ride Shoreditch → Clapham (~90%).',
    sentAt: '2027-06-15T16:00:00+01:00',
    feedback: null,
    quickReplies: ['What if I leave earlier?', 'Show the hourly forecast'],
    ...set,
  }
}

const QUESTION: ChatMessageView = { role: 'user', messageId: 'message-2', text: 'thanks' }

describe('withRating', () => {
  it("sets the notification's rating and leaves other messages alone", () => {
    const rated = withRating([aNotification(), QUESTION], 'notification-1', 'not_needed')
    expect(ratingOf(rated, 'notification-1')).toBe('not_needed')
    expect(rated[1]).toBe(QUESTION)
  })
})

describe('withActionStatus', () => {
  it('never touches a notification', () => {
    const notification = aNotification()
    expect(withActionStatus([notification], 'message-1', 'accepted')[0]).toBe(notification)
  })
})

describe('isSameThread', () => {
  it('is true for a poll that changed nothing, so the list is not re-rendered', () => {
    expect(isSameThread([aNotification(), QUESTION], [aNotification(), QUESTION])).toBe(true)
  })

  it('is false when a rating or a new message arrived', () => {
    const shown = [aNotification()]
    expect(isSameThread(shown, [aNotification({ feedback: 'useful' })])).toBe(false)
    expect(isSameThread(shown, [aNotification(), QUESTION])).toBe(false)
  })
})
