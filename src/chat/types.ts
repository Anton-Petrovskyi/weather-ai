// Shapes of the chat application layer: what handleMessage needs (ChatDeps, ChatRepository),
// what it returns (ChatReply + ChatTrace) and what it remembers between turns (pending actions
// and clarifications, stored as JSON on the assistant's message). Plain data, JSON-serialisable.
import type { ScorerKind } from '@/core/activities/built-ins'
import type { ThresholdOverrides, Thresholds } from '@/core/activities/thresholds'
import type { ScoreResult } from '@/core/activities/types'
import type { StripHour } from '@/core/answer/hourly-strip'
import type { CustomConditions, FeedbackRating, Intent, Weekday } from '@/core/intent/schema'
import type { NotificationKind } from '@/core/notify/dedup-key'
import type { NewPlaceSpec } from '@/core/places/new-place'
import type { KnownPlace, PostcodeMap } from '@/core/places/types'
import type { RoutineSchedule } from '@/core/routines/routine-change'
import type { RoutineSpec } from '@/core/routines/routine-from-draft'
import type { AskedQuestion, SuggestionDismissal } from '@/core/routines/suggest-routine'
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
  /** A custom activity's other words for the keyword fallback; [] for built-ins. */
  keywords: string[]
}

/** One of the user's routines (active or paused), as the chat reads and changes it. */
export interface ChatRoutine {
  id: string
  /** "Ride home", or the activity's name for a routine saved from chat. */
  name: string
  activityId: string
  rrule: string
  durationMin: number
  startPlaceId: string
  endPlaceId: string | null
  active: boolean
}

export interface UserContext {
  user: { id: string; name: string }
  /** The user's own places (home first) followed by public ones. */
  places: KnownPlace[]
  /** Built-ins first, then the user's custom activities. */
  activities: ChatActivity[]
  overridesByActivity: Record<string, ThresholdOverrides>
  routines: ChatRoutine[]
}

// ---- what the assistant remembers between turns ------------------------------------------

/** 'alternative': the third button some cards have (Pause, "Don't ask about cycling"). */
export type ActionStatus = 'pending' | 'accepted' | 'declined' | 'alternative'

/** A custom activity a routine card saves together with the routine (the card is the Yes). */
export interface NewActivityDraft {
  /** The user's words: "School pickup". */
  name: string
  conditions: CustomConditions | null
}

/**
 * What a change card does on its main button: stop (Delete, or Pause, or Keep it), delete (the
 * change would leave no days), pause, resume, or update to a new schedule.
 */
export type RoutineChangePlan =
  | { kind: 'stop' }
  | { kind: 'delete' }
  | { kind: 'pause' }
  | { kind: 'resume' }
  | { kind: 'update'; after: RoutineSchedule }

/**
 * "Is this a regular thing?": the routine the assistant offers to watch, prefilled from the
 * question(s). The user can edit every field on the card before Watch it.
 */
export interface RoutineOffer {
  /** soft: a footer under the answer that opens the card; strong: the card open, with a header. */
  strength: 'soft' | 'strong'
  /** The activity id, or "other:<words>" (what dismissals are keyed by). */
  activityKey: string
  /** null for an activity the user hasn't saved yet (`newActivity` says what to save). */
  activityId: string | null
  /** How the activity reads in a sentence: "cycling", "School pickup". */
  activityName: string
  newActivity: NewActivityDraft | null
  /** "Is this a regular thing? Tell me the days and time — …"; null for a strong offer. */
  invitation: string | null
  /** "You've asked about cycling around 17:00 on Mon and Tue."; null for a soft offer. */
  header: string | null
  days: Weekday[]
  /** "HH:mm" on a quarter hour. */
  time: string
  durationMin: number
  /** null when the question's place was unknown: Watch it waits for a chosen place. */
  startPlaceId: string | null
  /** null for an activity in one place ("At:"). */
  endPlaceId: string | null
  /** 'Add the place first: tell me "my school is at SW9".' when the place was unknown. */
  placeHint: string | null
}

/** Something the assistant offered to save or change; nothing is written until the user answers. */
export type PendingAction =
  | {
      type: 'save_routine'
      status: ActionStatus
      activityId: string
      routine: RoutineSpec
      /** Set when the routine is for an activity the user hasn't saved yet. */
      newActivity?: NewActivityDraft | null
    }
  | {
      type: 'save_custom_activity'
      status: ActionStatus
      activityText: string
      conditions: CustomConditions | null
    }
  | { type: 'save_place'; status: ActionStatus; place: NewPlaceSpec }
  | {
      type: 'change_routine'
      status: ActionStatus
      routineId: string
      routineName: string
      plan: RoutineChangePlan
    }
  | { type: 'suggest_routine'; status: ActionStatus; offer: RoutineOffer }

/** What the UI needs of a card: its type and answer, the change's kind, or the whole offer. */
export type PendingActionView =
  | { type: 'save_routine' | 'save_custom_activity' | 'save_place'; status: ActionStatus }
  | { type: 'change_routine'; status: ActionStatus; plan: RoutineChangePlan['kind'] }
  | { type: 'suggest_routine'; status: ActionStatus; offer: RoutineOffer }

/** A question the assistant asked; the next message is read as the answer. */
export interface PendingClarification {
  /** 'routine': "Which one?" before a change; candidates are the user's routines. */
  awaiting: 'place' | 'time' | 'activity' | 'routine'
  /** The request waiting for the answer. */
  intent: Intent
  candidates: { id: string; label: string }[]
}

// ---- what the assistant replies -----------------------------------------------------------

export type ReplyKind =
  | 'answer'
  | 'clarification'
  | 'confirm_routine'
  | 'confirm_place'
  /** "Ride home: Mon–Fri 17:00 → 16:00?" and the other change cards. */
  | 'confirm_change'
  | 'offer_activity'
  | 'preference_saved'
  | 'feedback_thanks'
  | 'unsupported'
  | 'beyond_forecast'
  /** The result of a Yes/No on a confirm or offer card. */
  | 'action_done'
  /** "I'll only warn you when rain is ≥ 70% likely": feedback raised the warn level. */
  | 'warn_level_changed'
  /** Something broke while answering; the reply is a plain apology. */
  | 'error'

/** What a stored message is: a reply, or a proactive notification delivered into the thread. */
export type MessageKind = ReplyKind | 'notification'

/** Debug view of how a reply was reached (shown in the UI's trace panel). */
/**
 * Where the intent came from: the LLM, the keyword fallback (no LLM, or it failed), or the
 * keyword fallback in an alert's or offer's context after the LLM said "unsupported" to a
 * follow-up it should have read ("what time to pick?").
 */
export type IntentSource = 'llm' | 'fallback' | 'context-fallback'

export interface ChatTrace {
  intentSource: IntentSource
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
  /**
   * Chips that send their text as the user's next message: "Which one?" lists the routines, a
   * best-time answer offers "Move my soccer to 12:00" and "Show the hourly forecast".
   */
  choices: string[]
  /** Null for replies to a Yes/No (no message was understood). */
  trace: ChatTrace | null
}

/** A proactive notification in the thread: the bubble with its feedback and quick replies. */
export interface NotificationMessageView {
  role: 'assistant'
  kind: 'notification'
  messageId: string
  /** null once the notification was deleted with its routine: the bubble stays, without buttons. */
  notificationId: string | null
  title: string
  text: string
  /** Simulated time it was delivered, ISO 8601. */
  sentAt: string
  feedback: FeedbackRating | null
  /** Chips that send a follow-up as the user's message; none once the notification is gone. */
  quickReplies: string[]
}

export type ChatMessageView =
  | { role: 'user'; messageId: string; text: string }
  | ({ role: 'assistant' } & ChatReply)
  | NotificationMessageView

/** Useful / Not needed on a notification bubble, and the warn-level message it may add. */
export interface NotificationRatingResult {
  rating: FeedbackRating
  /** Set when this rating raised the warn level: the assistant's message saying so. */
  notice: ChatReply | null
}

// ---- storage ------------------------------------------------------------------------------

/** A notification message's own data: its title (the body is the message text) and rating. */
export interface ThreadNotification {
  /** null once the notification was deleted with its routine. */
  notificationId: string | null
  /** The notification's activity; null once it was deleted. */
  activityId: string | null
  title: string
  rating: FeedbackRating | null
}

export interface StoredMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  kind: MessageKind | null
  strip: StripHour[]
  action: PendingAction | null
  clarification: PendingClarification | null
  /** Chips that send their text as the user's next message ("Show the hourly forecast"). */
  quickReplies: string[]
  trace: ChatTrace | null
  /** Simulated time it was written, ISO 8601. */
  createdAt: string
  /** Set for kind 'notification' only. */
  notification: ThreadNotification | null
}

export interface NewAssistantMessage {
  text: string
  kind: ReplyKind
  strip: StripHour[]
  action: PendingAction | null
  clarification: PendingClarification | null
  quickReplies: string[]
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

/** A `saved` place of the user's, from the local postcode map. */
export interface NewSavedPlace extends NewPlaceSpec {
  userId: string
}

/** A routine's new schedule, written as its rule and length. */
export interface RoutineUpdate {
  rrule: string
  durationMin: number
}

export interface NewDismissal extends SuggestionDismissal {
  userId: string
}

/** What answering a card writes (together with the card's new status, atomically). */
export type AcceptedAction =
  | { type: 'save_routine'; routine: NewRoutine; newActivity: NewCustomActivity | null }
  | { type: 'save_custom_activity'; activity: NewCustomActivity }
  | { type: 'save_place'; place: NewSavedPlace }
  | { type: 'delete_routine'; userId: string; routineId: string }
  | { type: 'set_routine_active'; userId: string; routineId: string; active: boolean }
  | { type: 'update_routine'; userId: string; routineId: string; update: RoutineUpdate }
  | { type: 'dismiss_offer'; dismissal: NewDismissal }

export interface NewFeedback {
  userId: string
  messageId: string | null
  rating: FeedbackRating
}

/** A Useful / Not needed on a delivered notification (a button or a reply in the chat). */
export interface NotificationRatingInput {
  userId: string
  notificationId: string
  rating: FeedbackRating
  /** Simulated time, ISO 8601. */
  at: string
}

/** A warn level that feedback raised for one of the user's activities. */
export interface RaisedWarnLevel {
  activityId: string
  activityName: string
  warnAt: number
}

/**
 * The latest notification in the recent thread and the routine occurrence it was about: the
 * context a follow-up ("what if I leave at 16:30?") is read in. Code only; never sent to the LLM.
 */
export interface RecentNotification {
  notificationId: string
  /** A rain warning or update, or an all-clear. */
  kind: NotificationKind
  routineId: string
  activityId: string
  startPlaceId: string
  /** null for a routine that stays in one place. */
  endPlaceId: string | null
  durationMin: number
  rrule: string
  /** The occurrence's London date, YYYY-MM-DD. */
  occurrenceDate: string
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
  /** `at`: simulated time, ISO 8601 (the thread shows and orders by the simulated clock). */
  saveUserMessage(userId: string, text: string, at: string): string
  saveAssistantMessage(userId: string, message: NewAssistantMessage, at: string): string
  /** The newest notification among the last `withinMessages` messages, if its routine exists. */
  recentNotification(userId: string, withinMessages: number): RecentNotification | null
  /**
   * Stores the rating (replacing an earlier one) and applies the warn-level rule, atomically.
   * Returns the new level when this rating raised it, else null. Throws for another user's.
   */
  rateNotification(input: NotificationRatingInput): RaisedWarnLevel | null
  markActionStatus(messageId: string, status: ActionStatus): void
  /** Answers a card: marks it `status` and writes what it offered, in one transaction. */
  acceptAction(messageId: string, accepted: AcceptedAction, status?: ActionStatus): void
  /** The user's activity questions, for the routine offer. */
  activityQuestions(userId: string): AskedQuestion[]
  /** `at`: simulated time, ISO 8601. */
  recordActivityQuestion(userId: string, question: AskedQuestion, at: string): void
  offerDismissals(userId: string): SuggestionDismissal[]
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
  /**
   * Runs one engine tick at the clock's now, after a routine is saved or changed in the chat,
   * so the change is checked at once (the composition root wires it to the engine).
   */
  recheck: () => Promise<void>
}

export interface ChatRequest {
  userId: string
  text: string
}
