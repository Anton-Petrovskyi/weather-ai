// How a routine is named in the demo panel and the tick decisions: "Ride home · Shoreditch → Clapham".
// Routines saved from chat have no name yet, so they fall back to the activity's name.

/** "Shoreditch → Clapham", or just the start place when the routine stays in one place. */
export function routeLabel(startLabel: string, endLabel: string | null): string {
  if (endLabel === null || endLabel === startLabel) return startLabel
  return `${startLabel} → ${endLabel}`
}

/** How the route reads in a sentence: "Shoreditch → Clapham", or "at Clapham Common". */
export function routePhrase(startLabel: string, endLabel: string | null): string {
  if (endLabel === null || endLabel === startLabel) return `at ${startLabel}`
  return routeLabel(startLabel, endLabel)
}

/** "Ride home · Shoreditch → Clapham" */
export function routineLabel(routineName: string, route: string): string {
  return `${routineName} · ${route}`
}
