// Example questions as one-tap chips, so a demo can start without typing.
const EXAMPLES = [
  'Will I need an umbrella tomorrow?',
  'Is Saturday good for the beach?',
  'Can I cycle home at 6?',
  'I cycle home from work weekdays at 17:45',
] as const

interface ExampleChipsProps {
  disabled: boolean
  onPick: (text: string) => Promise<void>
}

export function ExampleChips({ disabled, onPick }: ExampleChipsProps) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {EXAMPLES.map((example) => (
        <button
          key={example}
          type="button"
          disabled={disabled}
          onClick={() => void onPick(example)}
          className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs text-sky-900 hover:bg-sky-100 disabled:opacity-50"
        >
          {example}
        </button>
      ))}
    </div>
  )
}
