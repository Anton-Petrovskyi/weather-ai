// Tailwind classes for the weather editor: a soft fill, a coloured left accent and text colour
// per weather kind (calendar-app style), the dashed outline of an upcoming forecast's ghost
// block, the read-only stripes, and the calendar's sizes.
// Full class strings only, so Tailwind finds them.
import type { WeatherKind } from '@/lib/weather-kinds'

/** Height of one hour row; the grid is 24 of them. */
export const HOUR_HEIGHT_PX = 26

interface KindStyle {
  block: string
  /** A ghost block (upcoming forecast version): outline and text colour, no fill. */
  ghost: string
  /** The legend swatch. */
  swatch: string
}

export const KIND_STYLES: Record<WeatherKind, KindStyle> = {
  sunny: {
    block: 'border-amber-400 bg-amber-50 text-amber-900',
    ghost: 'border-amber-500 text-amber-900',
    swatch: 'border-amber-400 bg-amber-50',
  },
  cloudy: {
    block: 'border-slate-400 bg-slate-100 text-slate-800',
    ghost: 'border-slate-500 text-slate-800',
    swatch: 'border-slate-400 bg-slate-100',
  },
  showers: {
    block: 'border-sky-500 bg-sky-100 text-sky-900',
    ghost: 'border-sky-500 text-sky-900',
    swatch: 'border-sky-500 bg-sky-100',
  },
  rain: {
    block: 'border-blue-600 bg-blue-100 text-blue-950',
    ghost: 'border-blue-600 text-blue-950',
    swatch: 'border-blue-600 bg-blue-100',
  },
  storm: {
    block: 'border-indigo-700 bg-indigo-200 text-indigo-950',
    ghost: 'border-indigo-700 text-indigo-950',
    swatch: 'border-indigo-700 bg-indigo-200',
  },
  wind: {
    block: 'border-teal-600 bg-teal-100 text-teal-950',
    ghost: 'border-teal-600 text-teal-950',
    swatch: 'border-teal-600 bg-teal-100',
  },
  cold: {
    block: 'border-cyan-500 bg-cyan-50 text-cyan-950',
    ghost: 'border-cyan-500 text-cyan-950',
    swatch: 'border-cyan-500 bg-cyan-50',
  },
  heat: {
    block: 'border-orange-500 bg-orange-100 text-orange-950',
    ghost: 'border-orange-500 text-orange-950',
    swatch: 'border-orange-500 bg-orange-100',
  },
}

/** Read-only scenario blocks: diagonal stripes over the fill. */
export const READ_ONLY_STRIPES = {
  backgroundImage:
    'repeating-linear-gradient(135deg, rgba(255,255,255,0.65) 0 4px, transparent 4px 9px)',
}

export const DAY_CELL_CLASS = 'bg-amber-50/40'
export const NIGHT_CELL_CLASS = 'bg-slate-100/70'
export const PAST_CELL_CLASS = 'bg-slate-200/60'
