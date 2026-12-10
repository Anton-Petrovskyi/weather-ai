// "I don't mind drizzle on the bike": turns a preference into threshold overrides for one
// activity and saves them straight away (it is easy to undo by saying the opposite). Without
// an activity it asks "Which activity is that for?" first.
import { mergeThresholds } from '@/core/activities/thresholds'
import {
  ACTIVITY_CLARIFICATION_REPLY,
  renderPreferenceSaved,
  UNSUPPORTED_REPLY,
} from '@/core/answer/reply-templates'
import { describePreferenceChange } from '@/core/preferences/describe-preference-change'
import { overridesForPreference } from '@/core/preferences/preference-overrides'
import { sentenceNameOf } from './activity-names'
import { askAbout } from './clarification'
import type { Conversation } from './conversation'
import { plainReply, type ReplyDraft } from './reply-draft'
import type { ChatActivity, ChatDeps } from './types'
import type { Understanding } from './understand'

export function savePreference(
  deps: ChatDeps,
  conversation: Conversation,
  understanding: Understanding,
): ReplyDraft {
  const { intent } = understanding
  if (intent.preference === null) return plainReply('unsupported', UNSUPPORTED_REPLY, 'unsupported')
  const { activities, overridesByActivity } = conversation.context
  const activity = activities.find((candidate) => candidate.id === intent.activity)
  if (activity === undefined) return askWhichActivity(activities, understanding)

  const savedOverrides = overridesByActivity[activity.id] ?? {}
  const before = mergeThresholds(activity.defaults, savedOverrides)
  const change = overridesForPreference(intent.preference, before)
  deps.repo.upsertActivityOverrides(conversation.userId, activity.id, {
    ...savedOverrides,
    ...change,
  })
  const after = mergeThresholds(before, change)
  const text = renderPreferenceSaved(
    describePreferenceChange(before, after, sentenceNameOf(activity)),
  )
  return plainReply('preference_saved', text, `preference_saved:${activity.id}`)
}

function askWhichActivity(
  activities: readonly ChatActivity[],
  understanding: Understanding,
): ReplyDraft {
  const candidates = activities.map((activity) => ({ id: activity.id, label: activity.name }))
  return {
    ...plainReply('clarification', ACTIVITY_CLARIFICATION_REPLY, 'clarify:activity'),
    clarification: askAbout('activity', understanding.intent, candidates),
  }
}
