// Compact row of forecast hours under an answer: time, icon, chance of rain, temperature.
// Hours that drove the verdict (rain, cold, wind, dark) are tinted; the hours of the slot a
// best-time answer picked are outlined.
import type { StripHour, StripIcon } from '@/core/answer/hourly-strip'

const ICONS: Record<StripIcon, string> = {
  sun: '☀️',
  cloud: '⛅',
  drizzle: '🌦️',
  rain: '🌧️',
  moon: '🌙',
}

export function HourlyStrip({ hours }: { hours: StripHour[] }) {
  return (
    <ol className="mt-2 flex gap-1 overflow-x-auto pb-1" aria-label="Hourly forecast">
      {hours.map((hour) => (
        <li
          key={hour.time}
          aria-current={hour.chosen === true ? 'time' : undefined}
          className={`flex min-w-12 flex-col items-center rounded-md px-1.5 py-1 text-xs ${
            hour.highlight ? 'bg-amber-100 text-amber-950' : 'bg-slate-100 text-slate-700'
          } ${hour.chosen === true ? 'ring-2 ring-sky-500 ring-inset' : ''}`}
        >
          <span className="font-mono">{hour.time}</span>
          <span aria-hidden="true">{ICONS[hour.icon]}</span>
          <span>{hour.rainPct}%</span>
          <span>{hour.tempC}°</span>
        </li>
      ))}
    </ol>
  )
}
