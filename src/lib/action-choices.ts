// The answers a card's buttons send: accept (Yes, Save, Update, Delete, Watch it), decline (No,
// Cancel, Keep it, Not now) and the third button some cards have (Pause on "Stop watching …?",
// "Don't ask about cycling" on a routine offer). Shared by the UI and the server validator.

export const ACTION_CHOICES = ['accept', 'decline', 'alternative'] as const
export type ActionChoice = (typeof ACTION_CHOICES)[number]
