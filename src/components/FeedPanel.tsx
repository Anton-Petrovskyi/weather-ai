// Notification feed placeholder: proactive warnings / updates / all-clears appear here.
// Will poll the getFeed server fn.
export function FeedPanel() {
  return (
    <section
      aria-labelledby="feed-heading"
      className="flex min-h-80 flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h2 id="feed-heading" className="text-lg font-semibold text-slate-900">
        Notifications
      </h2>
      <p className="mt-3 text-sm text-slate-500">No notifications yet.</p>
    </section>
  )
}
