// Builds the intent-extraction prompt sent to the LLM: a static system prompt (role, field rules,
// few-shot examples) plus a short per-request prompt (today, place labels, allowed activities,
// the user's own last few messages, the message). Pure. It never contains forecast data,
// coordinates, addresses or stored routines, and never the assistant's earlier answers (they
// name the user's places and quote forecast numbers): the LLM only reads the user's words.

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
  message: string
}

export interface IntentPrompt {
  system: string
  prompt: string
}

const ROLE = `You extract the user's intent for a UK weather assistant and reply with JSON only.
Never answer the question. Never invent or mention weather (rain, temperatures, wind).`

const FIELD_RULES = `Rules:
- kind: activity_check (is it OK to do something / need an umbrella), forecast (general weather question), save_routine (a regular trip they make), save_preference (a standing like or dislike), feedback (about a previous answer), unsupported (off-topic).
- placeRef and timeRef: copy the user's own words ("home", "Brighton", "tmrw", "this arvo", "at 6"). Do not resolve or convert them. null if not said.
- activity: an id from the Activities list. If none fits, use "other", put the user's words in activityText and fill customConditions with sensible limits (maxRainProb 0-1, minTempC, maxWindMph, needsDaylight).
- save_routine: fill routine (fromPlace defaults to "home"; days as mon..sun; time as 24h HH:mm; durationMin if said).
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

export function buildIntentPrompt(input: PromptInput): IntentPrompt {
  const lines = [
    `Today: ${input.today}`,
    `Saved places: ${input.placeLabels.join(', ') || 'none'}`,
    `Activities: ${formatActivities(input.activities)}, other`,
    ...formatRecentUserMessages(input.recentUserMessages),
    `Message: ${input.message}`,
  ]
  return { system: SYSTEM_PROMPT, prompt: lines.join('\n') }
}
