// The words on a card's buttons and, once answered, its outcome line. One table for the UI's
// buttons and for the user's bubble the server saves ("Update", "Keep it", "Not now"), so
// the thread reads the same before and after a reload.
import type { PendingActionView } from '@/chat/types'
import type { ActionChoice } from './action-choices'

export interface ButtonLabels {
  accept: string
  decline: string
  /** The third button, on the cards that have one. */
  alternative: string | null
}

type Outcomes = Record<Exclude<PendingActionView['status'], 'pending'>, string>

const YES_NO: ButtonLabels = { accept: 'Yes', decline: 'No', alternative: null }
const SAVED_OUTCOMES: Outcomes = { accepted: '✓ Saved', declined: 'Not saved', alternative: '' }

const CHANGE_LABELS: Record<
  Extract<PendingActionView, { type: 'change_routine' }>['plan'],
  ButtonLabels
> = {
  stop: { accept: 'Delete', decline: 'Keep it', alternative: 'Pause' },
  delete: { accept: 'Delete', decline: 'Cancel', alternative: null },
  pause: { accept: 'Pause', decline: 'Cancel', alternative: null },
  resume: { accept: 'Resume', decline: 'Cancel', alternative: null },
  update: { accept: 'Update', decline: 'Cancel', alternative: null },
}

/** What the main button did, once pressed. */
const CHANGE_DONE: Record<keyof typeof CHANGE_LABELS, string> = {
  stop: '✓ Deleted',
  delete: '✓ Deleted',
  pause: '✓ Paused',
  resume: '✓ Resumed',
  update: '✓ Updated',
}

export function buttonLabels(action: PendingActionView): ButtonLabels {
  switch (action.type) {
    case 'save_place':
      return { accept: 'Save', decline: 'Cancel', alternative: null }
    case 'change_routine':
      return CHANGE_LABELS[action.plan]
    case 'suggest_routine':
      return {
        accept: 'Watch it',
        decline: 'Not now',
        alternative: `Don't ask about ${action.offer.activityName}`,
      }
    default:
      return YES_NO
  }
}

/** What the card says once answered: "✓ Updated", "Kept as it is", "Won't ask again". */
export function outcomeLabel(action: PendingActionView): string {
  if (action.status === 'pending') return ''
  return outcomesOf(action)[action.status]
}

/** The user's bubble for a button press: the button's own words. */
export function choiceText(action: PendingActionView, choice: ActionChoice): string {
  return buttonLabels(action)[choice] ?? buttonLabels(action).decline
}

function outcomesOf(action: PendingActionView): Outcomes {
  switch (action.type) {
    case 'change_routine':
      return {
        accepted: CHANGE_DONE[action.plan],
        declined: 'Kept as it is',
        alternative: '✓ Paused',
      }
    case 'suggest_routine':
      return { accepted: '✓ Watching', declined: 'Not now', alternative: "Won't ask again" }
    default:
      return SAVED_OUTCOMES
  }
}
