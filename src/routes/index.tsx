// Home page. Top row: the chat on the left (wide; proactive notifications arrive in it) and
// one tabbed card on the right (Today | My routines | My places). Bottom row: the weather editor
// (wide) with the demo controls to its right, so the clock and the week view sit side by side.
// The simulated "now" sits in the header. Demo state is owned here because the header clock,
// the Today tab, the demo panel and the weather editor show it.
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ChatPanel } from '@/components/ChatPanel'
import { DemoPanel } from '@/components/DemoPanel'
import { PlacesPanel } from '@/components/PlacesPanel'
import { RoutinesPanel } from '@/components/RoutinesPanel'
import { SidePanelTabs } from '@/components/SidePanelTabs'
import { SimClockBadge } from '@/components/SimClockBadge'
import { TodayCard } from '@/components/TodayCard'
import { useDemo } from '@/components/use-demo'
import { WeatherEditor } from '@/components/WeatherEditor'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const demo = useDemo()
  const now = demo.state?.now ?? null
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Weather Assistant</h1>
          <p className="mt-1 text-sm text-slate-600">
            Your UK weather, checked against your routines.
          </p>
        </div>
        <SimClockBadge now={now} />
      </header>
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-3">
        <ChatPanel />
        <YourDayTabs now={now} today={demo.state?.today ?? null} />
      </div>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <WeatherEditor now={now} />
        </div>
        <DemoPanel demo={demo} />
      </div>
    </main>
  )
}

type TodayRoutines = NonNullable<ReturnType<typeof useDemo>['state']>['today']

function YourDayTabs({ now, today }: { now: string | null; today: TodayRoutines | null }) {
  const [routineCount, setRoutineCount] = useState<number | null>(null)
  const [placeCount, setPlaceCount] = useState<number | null>(null)
  return (
    <SidePanelTabs
      label="Your day"
      tabs={[
        {
          id: 'today',
          label: 'Today',
          count: today?.length ?? null,
          content: <TodayCard now={now} routines={today ?? []} />,
        },
        {
          id: 'routines',
          label: 'My routines',
          count: routineCount,
          content: <RoutinesPanel onCountChange={setRoutineCount} />,
        },
        {
          id: 'places',
          label: 'My places',
          count: placeCount,
          content: <PlacesPanel onCountChange={setPlaceCount} />,
        },
      ]}
    />
  )
}
