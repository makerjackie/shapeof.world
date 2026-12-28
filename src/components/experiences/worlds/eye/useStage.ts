import { useEffect, type RefObject } from 'react'
import { sky, type Control } from './places'

/** The eye follows the pointer, a drag turns the picture, wheel and two fingers bring it closer; in the night sky a drag moves the moon. */
export function useStage(stage: RefObject<HTMLDivElement | null>, control: RefObject<Control>) {
  useEffect(() => {
    const target = stage.current; if (!target) return
    const fingers = new Map<number, { x: number; y: number }>(); let apart = 0
    const now = () => control.current, spread = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
    const point = (event: PointerEvent) => { const box = target.getBoundingClientRect(); now().pointer = { x: (event.clientX - box.left) / box.width * 2 - 1, y: 1 - (event.clientY - box.top) / box.height * 2 }; return box }
    const drag = (event: PointerEvent) => { const box = target.getBoundingClientRect(), width = box.width, height = box.height, { back } = sky({ width, height, upright: (width <= 720 && height > 510) || width / height < 0.9, low: height <= 510 && width > height }, now().set.side); now().set.moon = Math.min(1, Math.max(0, back(event.clientX - box.left))) }
    const down = (event: PointerEvent) => { fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); target.setPointerCapture(event.pointerId); apart = spread(); point(event); if (now().set.place === 'blind' && !now().set.found) { now().set.hold = true; drag(event) } }
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId); if (event.pointerType === 'mouse' || before) point(event)
      if (!before) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (now().set.place === 'blind') { if (now().set.hold) drag(event); return }
      if (now().set.place === 'retina' && now().set.signal) return
      if (fingers.size === 1) now().turn((event.clientX - before.x) * 0.0052, (event.clientY - before.y) * 0.0052)
      else { const wide = spread(); if (apart > 0 && wide > 0) now().zoom(Math.log(wide / apart)); apart = wide }
    }
    const up = (event: PointerEvent) => { fingers.delete(event.pointerId); apart = spread(); now().set.hold = false }
    const wheel = (event: WheelEvent) => { event.preventDefault(); now().zoom(Math.max(-0.12, Math.min(0.12, -event.deltaY * (event.deltaMode === 1 ? 18 : 1) * (event.ctrlKey ? 0.006 : 0.0011)))) }
    const key = (event: KeyboardEvent) => {
      if (!event.key.startsWith('Arrow') || (event.target as Element).closest('input, [role="slider"], [role="dialog"]')) return
      // Left and right alone lead through the steps; with shift they turn the picture.
      if (!event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return
      const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft'), y = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown'), c = now()
      if (c.set.place === 'retina' && c.set.signal) c.pointer = { x: Math.max(-1, Math.min(1, c.pointer.x + x * 0.08)), y: Math.max(-1, Math.min(1, c.pointer.y + y * 0.08)) }; else c.turn(-x * 0.08, y * 0.08)
    }
    target.addEventListener('pointerdown', down); target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up); target.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', key)
    return () => { target.removeEventListener('pointerdown', down); target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); target.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key) }
  }, [stage, control])
}
