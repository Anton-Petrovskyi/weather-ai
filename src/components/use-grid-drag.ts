// Hand-written pointer dragging for the weather editor's week grid: press on empty space to draw
// a new range, press a custom event's body to move it, or its top / bottom handle to resize it.
// While a drag runs, window listeners follow the pointer (so it can leave the block), Escape
// cancels, and release reports the result once: the maths lives in lib/grid-drag.ts.
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  type DragAnchor,
  type DragKind,
  dragRange,
  type SlotRange,
  sameRange,
  slotIndexAtPoint,
} from '@/lib/grid-drag'

const PRIMARY_BUTTON = 0

export interface GridDrag {
  anchor: DragAnchor
  /** The dragged custom event; null while drawing a new range. */
  eventId: string | null
  range: SlotRange
}

export interface GridDragHandlers {
  /** A new range was drawn (a plain click: one hour). */
  onCreate: (range: SlotRange) => void
  /** A custom event was moved or resized to a new range. */
  onEventChange: (eventId: string, range: SlotRange) => void
}

export interface GridDragControls {
  drag: GridDrag | null
  /** Pointer down on empty grid space. */
  startCreate: (event: ReactPointerEvent) => void
  /** Pointer down on a custom event's body or handle. */
  startEventDrag: (
    event: ReactPointerEvent,
    kind: DragKind,
    eventId: string,
    range: SlotRange,
  ) => void
  /** True once after a drag that changed an event: the click that follows must not open it. */
  consumeDragClick: () => boolean
}

export function useGridDrag(
  bodyRef: RefObject<HTMLDivElement | null>,
  handlers: GridDragHandlers,
): GridDragControls {
  const [drag, setDrag] = useState<GridDrag | null>(null)
  const dragRef = useRef<GridDrag | null>(null)
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers
  const suppressClick = useRef(false)

  function update(next: GridDrag | null) {
    dragRef.current = next
    setDrag(next)
  }

  function indexAt(clientX: number, clientY: number): number {
    const rect = bodyRef.current?.getBoundingClientRect()
    if (rect === undefined) return 0
    return slotIndexAtPoint({ x: clientX - rect.left, y: clientY - rect.top }, rect)
  }

  function begin(
    event: ReactPointerEvent,
    kind: DragKind,
    eventId: string | null,
    original?: SlotRange,
  ) {
    if (event.button !== PRIMARY_BUTTON) return
    suppressClick.current = false
    const pressIndex = indexAt(event.clientX, event.clientY)
    const anchor = {
      kind,
      pressIndex,
      original: original ?? { start: pressIndex, end: pressIndex + 1 },
    }
    update({ anchor, eventId, range: dragRange(anchor, pressIndex) })
  }

  const dragging = drag !== null
  // biome-ignore lint/correctness/useExhaustiveDependencies: the listeners only read refs, so they live exactly as long as the drag
  useEffect(() => {
    if (!dragging) return
    function move(event: PointerEvent) {
      const current = dragRef.current
      if (current === null) return
      const range = dragRange(current.anchor, indexAt(event.clientX, event.clientY))
      if (!sameRange(range, current.range)) update({ ...current, range })
    }
    function release() {
      const finished = dragRef.current
      update(null)
      if (finished !== null) report(finished)
    }
    function cancelOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') update(null)
    }
    function cancel() {
      update(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', cancelOnEscape)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', cancelOnEscape)
    }
  }, [dragging])

  function report(finished: GridDrag) {
    if (finished.eventId === null) {
      handlersRef.current.onCreate(finished.range)
      return
    }
    if (sameRange(finished.range, finished.anchor.original)) return
    suppressClick.current = true
    handlersRef.current.onEventChange(finished.eventId, finished.range)
  }

  return {
    drag,
    startCreate: (event) => begin(event, 'create', null),
    startEventDrag: (event, kind, eventId, range) => {
      event.stopPropagation()
      begin(event, kind, eventId, range)
    },
    consumeDragClick: () => {
      const suppressed = suppressClick.current
      suppressClick.current = false
      return suppressed
    },
  }
}
