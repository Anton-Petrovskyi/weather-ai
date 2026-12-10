// A tiny in-page signal: "the world changed" (clock moved, weather changed, tick ran, reset,
// or a routine accepted in chat). useDemo and useChat announce it; the chat (a tick may have
// delivered a notification) and the demo state listen and refetch.
// A plain window event keeps the panels decoupled without a shared store.

const DEMO_CHANGED_EVENT = 'demo:changed'

export function announceDemoChanged(): void {
  window.dispatchEvent(new Event(DEMO_CHANGED_EVENT))
}

/** Calls `listener` after every demo action; returns the unsubscribe function. */
export function onDemoChanged(listener: () => void): () => void {
  window.addEventListener(DEMO_CHANGED_EVENT, listener)
  return () => window.removeEventListener(DEMO_CHANGED_EVENT, listener)
}
