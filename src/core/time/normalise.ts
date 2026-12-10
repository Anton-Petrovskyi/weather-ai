// Cleans up a free-text time reference before parsing: lower case, no punctuation, and
// UK slang / common typos the LLM passes through as-is ("tmrw", "this arvo").

const SLANG_REPLACEMENTS: Readonly<Record<string, string>> = {
  tmrw: 'tomorrow',
  tmr: 'tomorrow',
  tmw: 'tomorrow',
  tomoz: 'tomorrow',
  tomorow: 'tomorrow',
  tommorow: 'tomorrow',
  tommorrow: 'tomorrow',
  arvo: 'afternoon',
  tonite: 'tonight',
}

export function normaliseTimeRef(timeRef: string | null): string {
  if (timeRef === null) return ''
  return timeRef
    .toLowerCase()
    .replace(/[^a-z0-9:./]+/g, ' ')
    .split(' ')
    .map((word) => word.replace(/\.+$/, ''))
    .filter((word) => word !== '')
    .map((word) => SLANG_REPLACEMENTS[word] ?? word)
    .join(' ')
}
