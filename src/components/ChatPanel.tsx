// Chat panel: the conversation with the assistant, proactive notifications included (reply to
// them like any message). Example chips to start, the message list, and the input. State,
// polling and server calls live in useChat.
import { ChatInput } from './ChatInput'
import { ExampleChips } from './ExampleChips'
import { MessageList } from './MessageList'
import { useChat } from './use-chat'

export function ChatPanel() {
  const chat = useChat()
  return (
    <section
      aria-labelledby="chat-heading"
      className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2"
    >
      <h2 id="chat-heading" className="text-lg font-semibold text-slate-900">
        Chat
      </h2>
      <MessageList
        messages={chat.messages}
        sending={chat.sending}
        canSend={chat.canSend}
        onRespond={chat.respond}
        onWatch={chat.watch}
        onRate={chat.rate}
        onSend={chat.send}
      />
      {chat.error !== null && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {chat.error}
        </p>
      )}
      <ExampleChips disabled={!chat.canSend} onPick={chat.send} />
      <ChatInput sending={chat.sending} disabled={!chat.canSend} onSend={chat.send} />
    </section>
  )
}
