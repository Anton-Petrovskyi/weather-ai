// Home page: chat, notification feed and demo controls side by side (stacked on mobile),
// with the simulated "now" in the header.
import { createFileRoute } from '@tanstack/react-router'
import { ChatPanel } from '@/components/ChatPanel'
import { DemoPanel } from '@/components/DemoPanel'
import { FeedPanel } from '@/components/FeedPanel'
import { SimClockBadge } from '@/components/SimClockBadge'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Weather Assistant</h1>
          <p className="mt-1 text-sm text-slate-600">
            Your UK weather, checked against your routines.
          </p>
        </div>
        <SimClockBadge />
      </header>
      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <ChatPanel />
        <FeedPanel />
        <DemoPanel />
      </div>
    </main>
  )
}
