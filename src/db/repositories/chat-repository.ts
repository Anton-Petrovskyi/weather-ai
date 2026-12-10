// The SQLite-backed ChatRepository: binds the repository functions to one open database, so
// src/chat receives an object and never touches Drizzle or a global connection.
import type { ChatRepository } from '@/chat/types'
import type { Db } from '../client'
import {
  insertActivityQuestion,
  loadActivityQuestions,
  loadOfferDismissals,
} from './activity-questions'
import {
  getMessage,
  lastAssistantMessage,
  markActionStatus,
  recentMessages,
  recentUserMessages,
  saveAssistantMessage,
  saveUserMessage,
} from './messages'
import { rateNotificationAtomically } from './notification-ratings'
import { acceptAction, insertFeedback, upsertActivityOverrides } from './saved-settings'
import { recentNotification } from './thread-notifications'
import { loadUserContext } from './user-context'

export function createChatRepository(db: Db): ChatRepository {
  return {
    loadUserContext: (userId) => loadUserContext(db, userId),
    recentUserMessages: (userId, limit) => recentUserMessages(db, userId, limit),
    recentMessages: (userId, limit) => recentMessages(db, userId, limit),
    lastAssistantMessage: (userId) => lastAssistantMessage(db, userId),
    getMessage: (userId, messageId) => getMessage(db, userId, messageId),
    saveUserMessage: (userId, text, at) => saveUserMessage(db, userId, text, at),
    saveAssistantMessage: (userId, message, at) => saveAssistantMessage(db, userId, message, at),
    recentNotification: (userId, withinMessages) => recentNotification(db, userId, withinMessages),
    rateNotification: (input) => rateNotificationAtomically(db, input),
    markActionStatus: (messageId, status) => markActionStatus(db, messageId, status),
    acceptAction: (messageId, accepted, status) => acceptAction(db, messageId, accepted, status),
    activityQuestions: (userId) => loadActivityQuestions(db, userId),
    recordActivityQuestion: (userId, question, at) =>
      insertActivityQuestion(db, userId, question, at),
    offerDismissals: (userId) => loadOfferDismissals(db, userId),
    upsertActivityOverrides: (userId, activityId, overrides) =>
      upsertActivityOverrides(db, userId, activityId, overrides),
    insertFeedback: (entry) => insertFeedback(db, entry),
  }
}
