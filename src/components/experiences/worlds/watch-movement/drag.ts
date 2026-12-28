import { useEffect, useRef } from 'react'
import type { Stage } from './stages'

export type Adjustment = 'crown' | 'regulator'
export type Turn = (seconds: number, dragging?: boolean) => void
export type Adjust = (which: Adjustment, delta: number) => void
export function gripFor(stage: Stage, part: string | undefined): Adjustment | undefined {
  if (stage === 'spring' && part === 'crown') return 'crown'
  if (stage === 'balance' && part === 'regulator') return 'regulator'
}

type Move = (e: PointerEvent, dx: number, dy: number) => void

/**
 * Track the original pointer outside the small grip. Canvas controls must
 * regain the orbit on cancellation too, even if another finger stays down.
 */
export function captureDrag(first: PointerEvent, moved: { current: boolean }, change: Move, release?: () => void) {
  const id = first.pointerId, controller = new AbortController()
  const { signal } = controller
  const target = first.target instanceof Element ? first.target.closest('button,canvas') ?? first.target : null
  let x = first.clientX, y = first.clientY
  moved.current = false
  function drag(e: PointerEvent) {
    if (e.pointerId !== id) return
    const dx = e.clientX - x, dy = e.clientY - y
    if (!moved.current && Math.hypot(dx, dy) < 4) return
    moved.current = true
    change(e, dx, dy)
    x = e.clientX; y = e.clientY
  }
  function stop(e?: Event) {
    if (signal.aborted || (e && 'pointerId' in e && e.pointerId !== id)) return
    controller.abort()
    if (target?.hasPointerCapture?.(id)) target.releasePointerCapture(id)
    if (e?.type !== 'pointerup') moved.current = false
    release?.()
  }
  // The pointer may already have left the document. Window listeners still
  // work if this browser cannot transfer capture from a nested label.
  try { target?.setPointerCapture?.(id) } catch { /* fall back to window */ }
  window.addEventListener('pointermove', drag, { capture: true, signal })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, stop, { capture: true, signal })
  }
  window.addEventListener('blur', stop, { signal })
  window.addEventListener('pagehide', stop, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }, { signal })
  return stop
}

/** The same gesture works on a 3D part and on its larger labelled handle. */
export function useDrag(stage: Stage) {
  const cleanup = useRef<(() => void) | null>(null)
  const moved = useRef(false)
  useEffect(() => () => cleanup.current?.(), [stage])

  const start = (first: PointerEvent, change: Move, release?: () => void) => {
    cleanup.current?.()
    cleanup.current = captureDrag(first, moved, change, () => { cleanup.current = null; release?.() })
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
