// Chat panel placeholder: the user asks questions ("Will I need an umbrella tomorrow?").
// Will call the sendMessage server fn.
export function ChatPanel() {
  return (
    <section
      aria-labelledby="chat-heading"
      className="flex min-h-80 flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h2 id="chat-heading" className="text-lg font-semibold text-slate-900">
        Chat
      </h2>
      <div className="mt-3 flex-1 rounded-md bg-slate-50 p-3 text-sm text-slate-500">
        Ask about the weather for your plans, e.g. “Will I need an umbrella tomorrow?”
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => e.preventDefault()}>
        <input
          type="text"
          disabled
          placeholder="Not wired yet"
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  )
}
