import { useEffect, useEffectEvent, type RefObject } from 'react'
import type { Control } from './places'

/** Drag turns the picture, wheel and two fingers bring it closer, a tap acts, and where there is something to draw on a finger draws. */
export function useStage(stage: RefObject<HTMLDivElement | null>, control: RefObject<Control>, pull?: () => void) {
  const comparing = useEffectEvent(() => Boolean(pull))
  const act = useEffectEvent((x: number, y: number) => { if (pull) pull(); else control.current.tap(x, y) })
  useEffect(() => {
    const target = stage.current; if (!target) return
    const fingers = new Map<number, { x: number; y: number }>(); let apart = 0, moved = 0, drawing = false
    const at = (event: PointerEvent) => { const box = target.getBoundingClientRect(); return [(event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2] as const }
    const spread = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
    const down = (event: PointerEvent) => { fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); target.setPointerCapture(event.pointerId); apart = spread(); moved = 0; if (fingers.size === 1) drawing = control.current.draw(...at(event), 'down'); else if (drawing) { control.current.draw(...at(event), 'up'); drawing = false } }
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId); if (!before) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); moved += Math.hypot(event.clientX - before.x, event.clientY - before.y)
      if (comparing()) return
      if (drawing) { control.current.draw(...at(event), 'move'); return }
      if (fingers.size === 1) control.current.turn((event.clientX - before.x) * 0.0052, (event.clientY - before.y) * 0.0052)
      else { const wide = spread(); if (apart > 0 && wide > 0) control.current.zoom(Math.log(wide / apart)); apart = wide }
    }
    const up = (event: PointerEvent) => { const here = fingers.delete(event.pointerId); apart = spread(); if (drawing && here) { control.current.draw(...at(event), 'up'); drawing = false } else if (here && moved < 7 && event.type === 'pointerup') act(...at(event)) }
    const wheel = (event: WheelEvent) => { event.preventDefault(); if (comparing()) return; control.current.zoom(Math.max(-0.12, Math.min(0.12, -event.deltaY * (event.deltaMode === 1 ? 18 : 1) * (event.ctrlKey ? 0.006 : 0.0011)))) }
    const key = (event: KeyboardEvent) => {
      const on = event.target as Element; if (on.closest('input, button, [role="slider"], [role="dialog"], a')) return
      if (event.key === ' ') { event.preventDefault(); act(0, 0) }
      if (comparing() || !event.key.startsWith('Arrow')) return
      control.current.turn(event.key === 'ArrowLeft' ? 0.08 : event.key === 'ArrowRight' ? -0.08 : 0, event.key === 'ArrowUp' ? 0.08 : event.key === 'ArrowDown' ? -0.08 : 0)
    }
    target.addEventListener('pointerdown', down); target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up); target.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', key)
    return () => { target.removeEventListener('pointerdown', down); target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); target.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key) }
  }, [stage, control])
}
