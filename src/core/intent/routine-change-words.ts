// The keyword fallback's reading of "change my routine" messages: "I no longer cycle" (stop),
// "pause my cycling alerts", "resume …", "only on Tuesdays and Fridays at 18:00" (replace the
// days), "no more soccer on Fridays" (remove days), "I cycle 1h earlier now" (shift), "move my
// soccer to 12:00" (a new time) and "my swim takes 1 hour now" (duration). Which routine is the chat's job, not this file's.
import { clockTimeIn, daysAfter, minutesBefore, takesMinutes } from './schedule-words'
import { ROUTINE_CHANGE_BOUNDS, type RoutineChange } from './schema'

const STOPPED = /\b(?:no longer|stopped|quit|gave up|given up)\b|n['’]?t\b.*\bany ?more\b/
const NO_MORE = /\bno more\b/
const PAUSE = /\bpause\b/
const RESUME = /\b(?:resume|unpause|restart)\b/
const ONLY_ON = 'only on'
/** "move my soccer to 12:00", "reschedule it to 14:30": the time after the last "to". */
const MOVE_TO = /\b(?:move|shift|reschedule)\b.*\bto\s+(.+)$/
/** "what if I leave 1h earlier?", "has the rain stopped?" ask; they don't change a routine. */
const QUESTION = /\?|\b(?:what if|if i|should i|can i|could i|would it)\b/

const NO_CHANGE: RoutineChange = {
  action: 'update',
  days: null,
  removeDays: null,
  time: null,
  shiftMinutes: null,
  durationMin: null,
}

/**
 * The change a message asks for, or null. `isNewSchedule`: the message already reads as a new
 * routine ("weekdays at 8:15, takes 25 mins"), so a length or time in it is not a change.
 */
export function matchRoutineChange(
  lowerText: string,
  isNewSchedule: boolean,
): RoutineChange | null {
  const onlyOn = daysAfter(lowerText, ONLY_ON)
  if (onlyOn !== null) return { ...NO_CHANGE, days: onlyOn, time: clockTimeIn(lowerText) }
  if (PAUSE.test(lowerText)) return { ...NO_CHANGE, action: 'pause' }
  if (RESUME.test(lowerText)) return { ...NO_CHANGE, action: 'resume' }
  if (QUESTION.test(lowerText)) return null
  const movedTo = movedToTime(lowerText)
  if (movedTo !== null) return { ...NO_CHANGE, time: movedTo }
  const ending = endingChange(lowerText)
  if (ending !== null) return ending
  if (isNewSchedule) return null
  return adjustment(lowerText)
}

/** The new clock time in "move my soccer to 12:00"; null when no time follows the "to". */
function movedToTime(lowerText: string): string | null {
  const target = MOVE_TO.exec(lowerText)?.[1]
  return target === undefined ? null : clockTimeIn(target)
}

/** "no more X on Fridays" drops days; "no more X" / "I stopped X" stops it altogether. */
function endingChange(lowerText: string): RoutineChange | null {
  if (!NO_MORE.test(lowerText) && !STOPPED.test(lowerText)) return null
  const removeDays = daysAfter(lowerText, 'on')
  if (removeDays !== null) return { ...NO_CHANGE, removeDays }
  return { ...NO_CHANGE, action: 'stop' }
}

/** "1h earlier", "30 min later", "takes 1 hour": in bounds, or nothing. */
function adjustment(lowerText: string): RoutineChange | null {
  const shiftMinutes = shiftIn(lowerText)
  if (shiftMinutes !== null) return { ...NO_CHANGE, shiftMinutes }
  const durationMin = takesMinutes(lowerText)
  if (durationMin !== null && isWithin(durationMin, ROUTINE_CHANGE_BOUNDS.durationMin)) {
    return { ...NO_CHANGE, durationMin }
  }
  return null
}

function shiftIn(lowerText: string): number | null {
  const earlier = minutesBefore(lowerText, 'earlier')
  const later = minutesBefore(lowerText, 'later')
  const shift = earlier === null ? later : -earlier
  if (shift === null || !isWithin(shift, ROUTINE_CHANGE_BOUNDS.shiftMinutes)) return null
  return shift
}

function isWithin(value: number, bounds: { min: number; max: number }): boolean {
  return value >= bounds.min && value <= bounds.max
}
