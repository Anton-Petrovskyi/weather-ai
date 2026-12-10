// Shared Tailwind classes for the small buttons in the side panels, so they all look alike.
// Each variant spells out its own colours: appending a colour class to another variant would
// leave two competing utilities, and the stylesheet order (not the class order) picks the winner.

const SMALL_BUTTON_BASE = 'rounded-md border px-2.5 py-1 text-xs disabled:opacity-50'

export const SMALL_BUTTON_CLASS = `${SMALL_BUTTON_BASE} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`

/** The main action of a form, e.g. Save. */
export const PRIMARY_SMALL_BUTTON_CLASS = `${SMALL_BUTTON_BASE} border-blue-600 bg-blue-600 font-medium text-white hover:bg-blue-700`

/** Destructive actions: Delete, Reset demo. */
export const DANGER_SMALL_BUTTON_CLASS = `${SMALL_BUTTON_BASE} border-slate-300 bg-white text-red-700 hover:bg-red-50`
