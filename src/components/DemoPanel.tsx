// Demo controls placeholder: shows simulated time, advances the clock, picks a weather scenario.
// Will call getSimTime / advanceClock / setScenario.
export function DemoPanel() {
  return (
    <section
      aria-labelledby="demo-heading"
      className="flex min-h-80 flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h2 id="demo-heading" className="text-lg font-semibold text-slate-900">
        Demo controls
      </h2>
      <dl className="mt-3 text-sm">
        <dt className="text-slate-500">Simulated time</dt>
        <dd className="font-mono text-slate-900">—</dd>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        {['+1 hour', '+1 day'].map((label) => (
          <button
            key={label}
            type="button"
            disabled
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm opacity-50"
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}
