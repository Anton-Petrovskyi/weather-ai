// The SQLite-backed ChatRepository: binds the repository functions to one open database, so
// src/chat receives an object and never touches Drizzle or a global connection.
import type { ChatRepository } from '@/chat/types'
import type { Db } from '../client'
import {
  getMessage,
  lastAssistantMessage,
  markActionStatus,
  recentMessages,
  recentUserMessages,
  saveAssistantMessage,
  saveUserMessage,
} from './messages'
import { acceptAction, insertFeedback, upsertActivityOverrides } from './saved-settings'
import { loadUserContext } from './user-context'

export function createChatRepository(db: Db): ChatRepository {
  return {
    loadUserContext: (userId) => loadUserContext(db, userId),
    recentUserMessages: (userId, limit) => recentUserMessages(db, userId, limit),
    recentMessages: (userId, limit) => recentMessages(db, userId, limit),
    lastAssistantMessage: (userId) => lastAssistantMessage(db, userId),
    getMessage: (userId, messageId) => getMessage(db, userId, messageId),
    saveUserMessage: (userId, text) => saveUserMessage(db, userId, text),
    saveAssistantMessage: (userId, message) => saveAssistantMessage(db, userId, message),
    markActionStatus: (messageId, status) => markActionStatus(db, messageId, status),
    acceptAction: (messageId, accepted) => acceptAction(db, messageId, accepted),
    upsertActivityOverrides: (userId, activityId, overrides) =>
      upsertActivityOverrides(db, userId, activityId, overrides),
    insertFeedback: (entry) => insertFeedback(db, entry),
  }
}
