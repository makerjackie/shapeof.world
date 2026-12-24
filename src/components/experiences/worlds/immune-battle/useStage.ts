import { useEffect, type RefObject } from 'react'
import type { Control } from './places'

/** Drag turns the picture, wheel and two fingers bring it closer; while searching, the scout follows the pointer instead. */
export function useStage(stage: RefObject<HTMLDivElement | null>, control: RefObject<Control>) {
  useEffect(() => {
    const target = stage.current; if (!target) return
    const fingers = new Map<number, { x: number; y: number }>(), keys = new Set<string>(); let apart = 0, moved = 0
    const steering = () => control.current.place === 'node' && control.current.node?.state.phase === 'search'
    const place = (event: PointerEvent) => { const box = target.getBoundingClientRect(); return { x: (event.clientX - box.left) / box.width * 2 - 1, y: 1 - (event.clientY - box.top) / box.height * 2 } }
    const spread = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
    const down = (event: PointerEvent) => { fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); target.setPointerCapture(event.pointerId); apart = spread(); moved = 0; control.current.pressed = true; if (steering()) control.current.pointer = place(event) }
    const move = (event: PointerEvent) => {
      if (steering()) { if (event.pointerType === 'mouse' || fingers.has(event.pointerId)) control.current.pointer = place(event); return }
      const before = fingers.get(event.pointerId); if (!before) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); moved += Math.hypot(event.clientX - before.x, event.clientY - before.y)
      if (fingers.size === 1) control.current.turn((event.clientX - before.x) * 0.0052, (event.clientY - before.y) * 0.0052)
      else { const wide = spread(); if (apart > 0 && wide > 0) control.current.zoom(Math.log(wide / apart)); apart = wide }
    }
    const up = (event: PointerEvent) => { const here = fingers.delete(event.pointerId); apart = spread(); if (!fingers.size) control.current.pressed = false; if (event.pointerType !== 'mouse') control.current.pointer = null; if (here && moved < 7 && !steering()) { const at = place(event); control.current.tap(at.x, at.y) } }
    const leave = (event: PointerEvent) => { if (event.pointerType === 'mouse' && !fingers.size) control.current.pointer = null }
    const wheel = (event: WheelEvent) => { event.preventDefault(); control.current.zoom(Math.max(-0.12, Math.min(0.12, -event.deltaY * (event.deltaMode === 1 ? 18 : 1) * (event.ctrlKey ? 0.006 : 0.0011)))) }
    // The arrow keys steer too, or turn the picture.
    const key = (event: KeyboardEvent) => {
      if (!event.key.startsWith('Arrow') || (event.target as Element).closest('input, [role="slider"], [role="dialog"]')) return
      if (event.type === 'keydown') keys.add(event.key); else keys.delete(event.key)
      const x = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), y = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))
      if (steering()) control.current.pointer = x || y ? { x: x * 0.7, y: y * 0.7 } : null
      else if (event.type === 'keydown') control.current.turn(-x * 0.08, y * 0.08)
    }
    target.addEventListener('pointerdown', down); target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up); target.addEventListener('pointerleave', leave); target.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', key); window.addEventListener('keyup', key)
    return () => { target.removeEventListener('pointerdown', down); target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); target.removeEventListener('pointerleave', leave); target.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key) }
  }, [stage, control])
}
