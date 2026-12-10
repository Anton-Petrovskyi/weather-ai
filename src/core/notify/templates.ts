// Notification text templates. Code-generated from scorer reason codes, never by the LLM,
// so wording is deterministic and testable.
import type { ScoreResult } from '../activities/types'
import type { NotificationKind } from './dedup-key'

export interface NotificationTemplateInput {
  kind: NotificationKind
  activityName: string
  /** Human label for the occurrence, e.g. "Tue 08:15 cycle to work". */
  occurrenceLabel: string
  score: ScoreResult
}

export interface RenderedNotification {
  title: string
  body: string
}

export function renderNotification(_input: NotificationTemplateInput): RenderedNotification {
  throw new Error('Not implemented: renderNotification')
}
