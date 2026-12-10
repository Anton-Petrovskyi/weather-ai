// Tiny number helpers for summarising forecast hours and days (max wind, total rain, ...).

/** Largest picked value. Expects at least one item. */
export function maxOf<T>(items: readonly T[], pick: (item: T) => number): number {
  return Math.max(...items.map(pick))
}

/** Smallest picked value. Expects at least one item. */
export function minOf<T>(items: readonly T[], pick: (item: T) => number): number {
  return Math.min(...items.map(pick))
}

export function sumOf<T>(items: readonly T[], pick: (item: T) => number): number {
  return items.reduce((total, item) => total + pick(item), 0)
}

/** Rounds to a fixed number of decimals, so numbers show sensible precision. */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}
