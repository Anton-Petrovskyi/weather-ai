// A reply as each step produces it, before it is saved: the text and card, plus the trace
// details of how it was reached. handleMessage adds the message id and the rest of the trace.
import type { StripHour } from '@/core/answer/hourly-strip'
import type { LlmUsage } from './llm/llm-call'
import type { ChatTrace, PendingAction, PendingClarification, ReplyKind } from './types'

export type TraceDetails = Pick<
  ChatTrace,
  'decision' | 'resolvedPlace' | 'resolvedWindow' | 'horizon' | 'score'
>

export interface ReplyDraft {
  kind: ReplyKind
  text: string
  strip: StripHour[]
  action: PendingAction | null
  clarification: PendingClarification | null
  /** Chips that send their text as the user's next message. */
  quickReplies: string[]
  details: TraceDetails
  rephraseUsed: boolean
  rephraseUsage: LlmUsage | null
}

/** A text-only reply: no strip, no card, no question pending. */
export function plainReply(kind: ReplyKind, text: string, decision: string): ReplyDraft {
  return {
    kind,
    text,
    strip: [],
    action: null,
    clarification: null,
    quickReplies: [],
    details: { decision },
    rephraseUsed: false,
    rephraseUsage: null,
  }
}
