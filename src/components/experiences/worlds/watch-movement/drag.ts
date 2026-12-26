import { useEffect, useRef } from 'react'
import type { Stage } from './stages'

export type Adjustment = 'crown' | 'regulator'
export type Turn = (seconds: number, dragging?: boolean) => void
export type Adjust = (which: Adjustment, delta: number) => void
export function gripFor(stage: Stage, part: string | undefined): Adjustment | undefined {
  if (stage === 'spring' && part === 'crown') return 'crown'
  if (stage === 'balance' && part === 'regulator') return 'regulator'
}

/**
 * Capture one finger until release, cancellation or a change of chapter.
 * The same gesture works on a 3D part and on its larger labelled handle.
 */
export function useDrag(stage: Stage) {
  const cleanup = useRef<(() => void) | null>(null)
  const moved = useRef(false)
  useEffect(() => () => cleanup.current?.(), [stage])

  const start = (first: PointerEvent, change: (e: PointerEvent, dx: number, dy: number) => void, release?: () => void) => {
    cleanup.current?.()
    moved.current = false
    let x = first.clientX, y = first.clientY
    function drag(e: PointerEvent) {
      if (e.pointerId !== first.pointerId) return
      const dx = e.clientX - x, dy = e.clientY - y
      if (!moved.current && Math.hypot(dx, dy) < 4) return
      moved.current = true
      change(e, dx, dy)
      x = e.clientX; y = e.clientY
    }
    function stop(e?: Event) {
      if (e instanceof PointerEvent && e.pointerId !== first.pointerId) return
      window.removeEventListener('pointermove', drag)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('blur', stop)
      cleanup.current = null
      release?.()
    }
    cleanup.current = stop
    window.addEventListener('pointermove', drag)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('blur', stop)
  }

  const adjust = (first: PointerEvent, which: Adjustment, change: Adjust, release?: () => void) => {
    start(first, (_, dx, dy) => {
      // The click keeps the ratchet in place on the return stroke.
      if (which === 'regulator') change(which, dx / 110)
      else if (dy < 0) change(which, -dy / 320)
    }, release)
  }
  return { moved, start, adjust }
}
