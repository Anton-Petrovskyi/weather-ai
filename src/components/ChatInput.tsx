// The message box and Send button. Enter submits (it's a form); disabled until the history
// has loaded and while a message is on its way.
import { type FormEvent, useState } from 'react'
import { MAX_MESSAGE_LENGTH } from '@/lib/chat-limits'

interface ChatInputProps {
  sending: boolean
  disabled: boolean
  onSend: (text: string) => Promise<void>
}

export function ChatInput({ sending, disabled, onSend }: ChatInputProps) {
  const [text, setText] = useState('')
  const canSend = !disabled && text.trim() !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!canSend) return
    void onSend(text)
    setText('')
  }

  return (
    <form className="mt-3 flex gap-2" onSubmit={submit}>
      <input
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={MAX_MESSAGE_LENGTH}
        placeholder="Ask about the weather for your plans…"
        aria-label="Message"
        className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
      />
      <button
        type="submit"
        disabled={!canSend}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {sending ? 'Sending…' : 'Send'}
      </button>
    </form>
  )
}
