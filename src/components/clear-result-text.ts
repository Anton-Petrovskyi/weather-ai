// The one-line results under the Demo panel's "Start from scratch" buttons: what a clear
// removed ("Cleared 3 routines.") and, for places, which ones it kept because routines still
// use them. Pure, so the wording is tested without rendering.
import type { ClearOutcome, KeptPlace } from '@/lib/proactive-types'

/** "Cleared 4 weather events and 2 scenarios.", "Cleared 1 place; kept 2 still used by routines." */
export function describeClearOutcome(outcome: ClearOutcome): string {
  switch (outcome.cleared) {
    case 'weather':
      return describeWeatherCleared(outcome.events, outcome.scenarios)
    case 'routines':
      return `Cleared ${countOf(outcome.routines, 'routine')}.`
    case 'places':
      return describePlacesCleared(outcome.places, outcome.kept.length)
  }
}

/**
 * "Kept 2 places still used by routines: Clapham Common (Soccer), London Fields Lido
 * (Swimming). Clear routines first." Null when nothing was kept.
 */
export function describeKeptPlaces(kept: readonly KeptPlace[]): string | null {
  if (kept.length === 0) return null
  const named = kept.map((place) => `${place.label} (${place.usedBy.join(', ')})`).join(', ')
  return `Kept ${countOf(kept.length, 'place')} still used by routines: ${named}. Clear routines first.`
}

function describeWeatherCleared(events: number, scenarios: number): string {
  return `Cleared ${countOf(events, 'weather event')} and ${countOf(scenarios, 'scenario')}.`
}

function describePlacesCleared(cleared: number, kept: number): string {
  const clearedText = `Cleared ${countOf(cleared, 'place')}`
  if (kept === 0) return `${clearedText}.`
  return `${clearedText}; kept ${kept} still used by routines.`
}

/** "1 place", "0 places", "3 places". */
function countOf(count: number, singular: string): string {
  return `${count} ${count === 1 ? singular : `${singular}s`}`
}
