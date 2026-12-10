// Shapes of the chat application layer: what handleMessage needs (ChatDeps, ChatRepository),
// what it returns (ChatReply + ChatTrace) and what it remembers between turns (pending actions
// and clarifications, stored as JSON on the assistant's message). Plain data, JSON-serialisable.
import type { ScorerKind } from '@/core/activities/built-ins'
import type { ThresholdOverrides, Thresholds } from '@/core/activities/thresholds'
import type { ScoreResult } from '@/core/activities/types'
import type { StripHour } from '@/core/answer/hourly-strip'
import type { CustomConditions, FeedbackRating, Intent } from '@/core/intent/schema'
import type { KnownPlace, PostcodeMap } from '@/core/places/types'
import type { RoutineSpec } from '@/core/routines/routine-from-draft'
import type { Horizon } from '@/core/time/types'
import type { Clock } from '@/providers/clock/clock'
import type { LlmAdapter } from '@/providers/llm'
import type { WeatherProvider } from '@/providers/weather/weather-provider'
import type { LlmFailureReason, LlmUsage } from './llm/llm-call'

// ---- what the user has --------------------------------------------------------------------

/** A built-in or one of the user's custom activities, ready to score. */
export interface ChatActivity {
  id: string
  name: string
  scorer: ScorerKind
  defaults: Thresholds
  builtIn: boolean
}

export interface UserContext {
  user: { id: string; name: string }
  /** The user's own places (home first) followed by public ones. */
  places: KnownPlace[]
  /** Built-ins first, then the user's custom activities. */
  activities: ChatActivity[]
  overridesByActivity: Record<string, ThresholdOverrides>
}

// ---- what the assistant remembers between turns ------------------------------------------

export type ActionStatus = 'pending' | 'accepted' | 'declined'

/** Something the assistant offered to save; nothing is saved until the user says Yes. */
export type PendingAction =
  | { type: 'save_routine'; status: ActionStatus; activityId: string; routine: RoutineSpec }
  | {
      type: 'save_custom_activity'
      status: ActionStatus
      activityText: string
      conditions: CustomConditions | null
    }

export type PendingActionView = Pick<PendingAction, 'type' | 'status'>

/** A question the assistant asked; the next message is read as the answer. */
export interface PendingClarification {
  awaiting: 'place' | 'time' | 'activity'
  /** The request waiting for the answer. */
  intent: Intent
  candidates: { id: string; label: string }[]
}

// ---- what the assistant replies -----------------------------------------------------------

export type ReplyKind =
  | 'answer'
  | 'clarification'
  | 'confirm_routine'
  | 'offer_activity'
  | 'preference_saved'
  | 'feedback_thanks'
  | 'unsupported'
  | 'beyond_forecast'
  /** The result of a Yes/No on a confirm or offer card. */
  | 'action_done'
  /** Something broke while answering; the reply is a plain apology. */
  | 'error'

/** Debug view of how a reply was reached (shown in the UI's trace panel). */
export interface ChatTrace {
  intentSource: 'llm' | 'fallback'
  fallbackReason?: LlmFailureReason
  intent: Intent
  resolvedPlace?: string
  resolvedWindow?: { label: string; start: string; end: string }
  horizon?: Horizon
  score?: ScoreResult
  /** Which path produced the reply, e.g. "answer:umbrella" or "clarify:place". */
  decision: string
  /** Tokens and latency of every LLM call for this reply; null when none was made. */
  usage: LlmUsage | null
  rephraseUsed: boolean
  totalMs: number
}

export interface ChatReply {
  messageId: string
  text: string
  kind: ReplyKind
  strip: StripHour[]
  action: PendingActionView | null
  /** Null for replies to a Yes/No (no message was understood). */
  trace: ChatTrace | null
}

export type ChatMessageView =
  | { role: 'user'; messageId: string; text: string }
  | ({ role: 'assistant' } & ChatReply)

// ---- storage ------------------------------------------------------------------------------

export interface StoredMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  kind: ReplyKind | null
  strip: StripHour[]
  action: PendingAction | null
  clarification: PendingClarification | null
  trace: ChatTrace | null
}

export interface NewAssistantMessage {
  text: string
  kind: ReplyKind
  strip: StripHour[]
  action: PendingAction | null
  clarification: PendingClarification | null
  intent: Intent | null
  trace: ChatTrace | null
}

export interface NewRoutine extends RoutineSpec {
  userId: string
  activityId: string
}

export interface NewCustomActivity {
  id: string
  ownerUserId: string
  name: string
  thresholds: Thresholds
}

/** What a Yes on a card saves. */
export type AcceptedAction =
  | { type: 'save_routine'; routine: NewRoutine }
  | { type: 'save_custom_activity'; activity: NewCustomActivity }

export interface NewFeedback {
  userId: string
  messageId: string | null
  rating: FeedbackRating
}

/** Everything the chat reads and writes. Implemented over SQLite in src/db/repositories. */
export interface ChatRepository {
  loadUserContext(userId: string): UserContext
  /** The text of the user's own last `limit` messages, oldest first (for the LLM prompt). */
  recentUserMessages(userId: string, limit: number): string[]
  /** The last `limit` messages, oldest first. */
  recentMessages(userId: string, limit: number): StoredMessage[]
  lastAssistantMessage(userId: string): StoredMessage | null
  getMessage(userId: string, messageId: string): StoredMessage | null
  saveUserMessage(userId: string, text: string): string
  saveAssistantMessage(userId: string, message: NewAssistantMessage): string
  markActionStatus(messageId: string, status: ActionStatus): void
  /** Yes on a card: marks it accepted and saves what it offered, in one transaction. */
  acceptAction(messageId: string, accepted: AcceptedAction): void
  upsertActivityOverrides(userId: string, activityId: string, overrides: ThresholdOverrides): void
  insertFeedback(feedback: NewFeedback): void
}

// ---- dependencies -------------------------------------------------------------------------

export interface ChatDeps {
  clock: Clock
  weather: WeatherProvider
  llm: LlmAdapter
  repo: ChatRepository
  /** Outward codes users may type instead of a place ("SW4"). */
  postcodes: PostcodeMap
  /** LLM_REPHRASE: let the LLM reword template answers (numbers are checked). */
  rephrase: boolean
}

export interface ChatRequest {
  userId: string
  text: string
}
