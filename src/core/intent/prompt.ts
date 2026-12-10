// Builds the intent-extraction prompt sent to the LLM: a static system prompt (role, field rules,
// few-shot examples) plus a short per-request prompt (today, place labels, allowed activities,
// the user's own last few messages, one context label: the activity of a routine offer the
// assistant just made, or the activity and time of an alert the user just got; the message).
// Pure. It never contains forecast data, coordinates, addresses, places of routines or stored
// routines, and never the assistant's earlier answers or an alert's text (they name the user's
// places and quote forecast numbers): the LLM only reads the user's words and labels.

/** Older messages add tokens but rarely change the intent. */
export const MAX_RECENT_MESSAGES = 4

export interface PromptInput {
  /** Human-readable local "now", e.g. 'Tuesday 15 June 2027, 16:05'. */
  today: string
  /** Labels of the user's saved places ("home", "work"); never addresses. */
  placeLabels: string[]
  activities: { id: string; name: string }[]
  /** The user's own earlier messages, oldest first. */
  recentUserMessages: string[]
  /**
   * The activity's name when the assistant's last message asked "Is this a regular thing?":
   * a bare "weekdays at 8:15" then answers it. A label only, like the place labels.
   */
  offeredActivity?: string | null
  /** The alert the user just got, when the reply is read in its context. Labels only. */
  alertContext?: AlertContext | null
  message: string
}

/** "a rain alert for their soccer at 09:00 today": no place, no address, no forecast numbers. */
export interface AlertContext {
  kind: 'rain' | 'all_clear'
  /** How the activity reads in a sentence: "soccer", "cycling". */
  activityName: string
  /** The routine's start, "HH:mm". */
  time: string
  /** "today", "tomorrow", "Monday". */
  day: string
}

export interface IntentPrompt {
  system: string
  prompt: string
}

const ROLE = `You extract the user's intent for a UK weather assistant and reply with JSON only.
Never answer the question. Never invent or mention weather (rain, temperatures, wind).`

const FIELD_RULES = `Rules:
- kind: activity_check (is it OK to do something / need an umbrella), forecast (general weather question), save_routine (a regular trip or activity they do), change_routine (changing, pausing, resuming or no longer doing one they have), save_preference (a standing like or dislike), save_place (naming a place by its postcode), feedback (about a previous answer), unsupported (off-topic).
- placeRef and timeRef: copy the user's own words ("home", "Brighton", "tmrw", "this arvo", "at 6"). Do not resolve or convert them. null if not said.
- activity: an id from the Activities list. If none fits, use "other", put the user's words in activityText and fill customConditions with sensible limits (maxRainProb 0-1, minTempC, maxWindMph, needsDaylight).
- save_routine: fill routine (fromPlace defaults to "home"; days as mon..sun; time as 24h HH:mm; durationMin if said).
- After "Assistant just asked: is <activity> a regular thing?", a reply of just days and a time ("weekdays at 8:15") is save_routine for that activity.
- bestTime: true when the user asks which time is best for an activity ("best time for the beach on Saturday?", "when's best for a swim?"); timeRef keeps the day or "later"/"earlier" if said. Otherwise null.
- After "Context: the user just got a rain alert for their <activity> …", a follow-up like "what if I schedule it later?", "what time should I pick?", "when's best?" or "can I move it?" is activity_check for that activity with bestTime true. A moved departure on its own ("what if I leave earlier?", "if I go at 16:30") is activity_check with that timeRef and bestTime null; "show the hourly forecast" is forecast.
- change_routine: activity is the routine's; fill routineChange. action: stop (no longer does it), pause, resume, or update. For update: days REPLACES the days ("only on …"), removeDays for "no more … on Fridays", time for a new HH:mm ("move my ride to 18:00"), shiftMinutes for "1h earlier" (-60) or "30 min later" (30), durationMin for a new length. Unsaid fields are null.
- save_place: fill place with the user's name for it and the postcode exactly as typed.
- save_preference: pick the closest preference value.
- feedback: useful or not_needed.
- Several questions in one message: extract only the first.
- Expect typos and UK slang: tmrw/tomoz = tomorrow, arvo = afternoon, sat = Saturday.
- needsClarification: true only if the request is genuinely ambiguous and code cannot proceed. A missing place or time is fine: code uses defaults.
- Fields not mentioned in an example are null; needsClarification is false.`

const FEW_SHOT_EXAMPLES = `Examples:
"Will I need an umbrella tomorrow?" -> {"kind":"activity_check","activity":"umbrella","timeRef":"tomorrow"}
"Is Saturday good for the beach in Brighton?" -> {"kind":"activity_check","activity":"beach","placeRef":"Brighton","timeRef":"Saturday"}
"can I cycle home at 6" -> {"kind":"activity_check","activity":"cycling","placeRef":"home","timeRef":"at 6"}
"paddleboarding Sunday?" -> {"kind":"activity_check","activity":"other","activityText":"paddleboarding","timeRef":"Sunday","customConditions":{"maxRainProb":0.3,"minTempC":14,"maxWindMph":12,"needsDaylight":true}}
"this arvo any good for a run in the park?" -> {"kind":"activity_check","activity":"other","activityText":"run","placeRef":"the park","timeRef":"this arvo","customConditions":{"maxRainProb":0.5,"minTempC":0,"maxWindMph":25,"needsDaylight":true}}
"I cycle to work mon-fri 8:15, takes 25 mins" -> {"kind":"save_routine","activity":"cycling","routine":{"fromPlace":"home","toPlace":"work","days":["mon","tue","wed","thu","fri"],"time":"08:15","durationMin":25}}
"best time for the beach on Saturday?" -> {"kind":"activity_check","activity":"beach","timeRef":"Saturday","bestTime":true}
Context: the user just got a rain alert for their cycling at 17:00 today. "what time should I go then?" -> {"kind":"activity_check","activity":"cycling","bestTime":true}
"I stopped cycling" -> {"kind":"change_routine","activity":"cycling","routineChange":{"action":"stop"}}
"move my ride to 18:00" -> {"kind":"change_routine","activity":"cycling","routineChange":{"action":"update","time":"18:00"}}
"I cycle 1h earlier now" -> {"kind":"change_routine","activity":"cycling","routineChange":{"action":"update","shiftMinutes":-60}}
"I only ride on Tuesdays and Fridays at 18:00 now" -> {"kind":"change_routine","activity":"cycling","routineChange":{"action":"update","days":["tue","fri"],"time":"18:00"}}
"no more beach on Sundays" -> {"kind":"change_routine","activity":"beach","routineChange":{"action":"update","removeDays":["sun"]}}
"my gym is at SE1" -> {"kind":"save_place","place":{"name":"gym","postcode":"SE1"}}
"don't mind drizzle on the bike" -> {"kind":"save_preference","activity":"cycling","preference":"drizzle_ok"}
"tell me a joke" -> {"kind":"unsupported"}`

const SYSTEM_PROMPT = [ROLE, FIELD_RULES, FEW_SHOT_EXAMPLES].join('\n\n')

function formatActivities(activities: PromptInput['activities']): string {
  return activities.map((activity) => `${activity.id} (${activity.name})`).join(', ')
}

/** The last MAX_RECENT_MESSAGES user messages, one per line; empty when there are none. */
function formatRecentUserMessages(messages: string[]): string[] {
  const recent = messages.slice(-MAX_RECENT_MESSAGES)
  if (recent.length === 0) return []
  return ["User's earlier messages:", ...recent.map((text) => `user: ${text}`)]
}

function formatOffer(offeredActivity: string | null): string[] {
  if (offeredActivity === null) return []
  return [`Assistant just asked: is ${offeredActivity} a regular thing?`]
}

const ALERT_NAMES: Record<AlertContext['kind'], string> = {
  rain: 'a rain alert',
  all_clear: 'an all-clear',
}

/** "Context: the user just got a rain alert for their soccer at 09:00 today." */
export function formatAlertContext(alert: AlertContext | null): string[] {
  if (alert === null) return []
  const subject = `their ${alert.activityName} at ${alert.time} ${alert.day}`
  return [`Context: the user just got ${ALERT_NAMES[alert.kind]} for ${subject}.`]
}

export function buildIntentPrompt(input: PromptInput): IntentPrompt {
  const lines = [
    `Today: ${input.today}`,
    `Saved places: ${input.placeLabels.join(', ') || 'none'}`,
    `Activities: ${formatActivities(input.activities)}, other`,
    ...formatRecentUserMessages(input.recentUserMessages),
    ...formatOffer(input.offeredActivity ?? null),
    ...formatAlertContext(input.alertContext ?? null),
    `Message: ${input.message}`,
  ]
  return { system: SYSTEM_PROMPT, prompt: lines.join('\n') }
}
