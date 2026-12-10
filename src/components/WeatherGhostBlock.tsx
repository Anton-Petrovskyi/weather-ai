// One day segment of a ghost block on the editor's calendar: an overlay of an active scenario's
// NEXT forecast version ("⏳ From 15:00: 🌧 Rain 85%"), dashed and unfilled, in its own lane
// next to the block in effect now. It never changes the hour backgrounds or tooltips; clicking
// it opens the scenario's popover with the version timeline.
import type { DaySegment } from '@/lib/grid-drag'
import type { UpcomingBlock } from '@/lib/weather-editor-types'
import { classifyWeather } from '@/lib/weather-kinds'
import { SLOTS_PER_HOUR } from '@/lib/week-calendar'
import { ghostLabel, ghostTooltip, ghostWeather, ghostWhen } from './scenario-text'
import { KIND_STYLES } from './weather-editor-styles'
import type { BlockBox } from './weather-grid-layout'

/** Below this many hours a segment shows one line only. */
const COMPACT_HOURS = 2

interface WeatherGhostBlockProps {
  block: UpcomingBlock
  segment: DaySegment
  box: BlockBox
  onOpen: () => void
}

export function WeatherGhostBlock({ block, segment, box, onOpen }: WeatherGhostBlockProps) {
  const kind = classifyWeather(block.set)
  const hours = (segment.endSlot - segment.startSlot) / SLOTS_PER_HOUR
  const tooltip = ghostTooltip(block)
  return (
    <button
      type="button"
      aria-label={tooltip}
      title={tooltip}
      onPointerDown={(pointer) => pointer.stopPropagation()}
      onClick={onOpen}
      className={`absolute z-10 overflow-hidden rounded-md border-2 border-dashed bg-transparent text-left text-[11px] leading-tight opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-blue-600 ${KIND_STYLES[kind].ghost}`}
      style={{
        top: box.top + 1,
        height: box.height - 2,
        left: `calc(${box.left}% + 2px)`,
        width: `calc(${box.width}% - 3px)`,
      }}
    >
      {hours < COMPACT_HOURS ? (
        <span className="block truncate px-1 py-0.5 font-semibold">{ghostLabel(block)}</span>
      ) : (
        <span className="block px-1 py-0.5">
          <span className="block truncate font-semibold">{ghostWhen(block)}</span>
          <span className="block truncate">{ghostWeather(block.set)}</span>
          <span className="block truncate opacity-80">{block.scenarioId}</span>
        </span>
      )}
    </button>
  )
}
