// Chat answer templates: turn an Intent plus a scorer result into the assistant's reply.
// Deterministic text from reason codes; the LLM never writes the weather verdict.
import type { ScoreResult } from '../activities/types'
import type { Intent } from '../intent/schema'

export interface AnswerTemplateInput {
  intent: Intent
  placeLabel: string
  /** Human label for the resolved time window, e.g. "tomorrow 07:00–19:00". */
  windowLabel: string
  score: ScoreResult
}

export function renderAnswer(_input: AnswerTemplateInput): string {
  throw new Error('Not implemented: renderAnswer')
}

/** Reply for intents we could not act on (unknown kind, unresolved place/time). */
export function renderClarification(
  _intent: Intent,
  _missing: 'place' | 'time' | 'activity',
): string {
  throw new Error('Not implemented: renderClarification')
}
