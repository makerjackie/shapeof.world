import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import * as T from 'three'
import { Pin } from '~/components/experiences/world-kit'
import { beat, positionPin } from './beat'
import { PINS, type PinId } from './content'
import { labelAt, ringAt, type Box } from './placement'

type Layer = RefObject<HTMLDivElement | null>
type Props = {
  layer: Layer; ids: readonly PinId[]
  picked: PinId | null; name: (id: PinId) => string; onPick: (id: PinId) => void
}

export function Landmarks({ layer, ids, picked, name, onPick }: Props) {
  // The DOM commits a card before the canvas sees the new layout. Do not
  // paint the previous coordinates across the card in that first frame.
  useLayoutEffect(() => {
    layer.current?.querySelectorAll<HTMLElement>('[data-mark]').forEach(mark => { mark.style.visibility = 'hidden' })
  }, [layer, picked])
  return (
    <div className="hb-landmarks" ref={layer} data-experience-overlay="true" data-selection={picked ?? ''}>
      {ids.map(id => (
        <div key={id} className={'hb-pin hb-pin-' + id} data-mark={id}>
          <i aria-hidden="true" />
          <Pin label={name(id)} always={picked ? picked === id : PINS[id].always} onClick={() => onPick(id)} />
        </div>
      ))}
    </div>
  )
}

type Mark = {
  id: PinId; group: HTMLElement; line: HTMLElement; label: HTMLElement
  w: number; h: number; ring: ReturnType<typeof ringAt>; labelAt: ReturnType<typeof labelAt>
}

function visible(id: PinId, p: T.Vector3) {
  if (id === 'coronary') return p.z + p.x * .65 >= 40
  if (id === 'sinus' || id === 'node' || id === 'his' || id === 'purkinje') return true
  const c = beat.cut.value
  return c.w <= 18 && p.x * c.x + p.y * c.y + p.z * c.z >= c.w + 15
}

/** All markers project in a single pass, after the camera and walls move.
 * Measure text only on layout changes, never during a heartbeat. */
export function ProjectLandmarks({ layer, ids, picked }: Pick<Props, 'layer' | 'ids' | 'picked'>) {
  const { width, height } = useThree(s => s.size), invalidate = useThree(s => s.invalidate)
  const marks = useRef<Mark[]>([]), controls = useRef<Box[]>([])
  const point = useRef(new T.Vector3())
  useLayoutEffect(() => {
    const panel = layer.current, root = panel?.closest<HTMLElement>('.wk')
    if (!panel || !root || !ids.length) return
    const items: Mark[] = Array.from(panel.querySelectorAll<HTMLElement>('[data-mark]'), group => ({
      id: group.dataset.mark as PinId, group, line: group.querySelector('i')!, label: group.querySelector('span')!,
      w: 0, h: 0, ring: null, labelAt: null,
    }))
    marks.current = items
    const bars = Array.from(root.querySelectorAll<HTMLElement>(
      (picked ? '.wk-card' : '.wk-title') + ', .wk-tools, .wk-hint, .wk-transport, .wk-steps, .hb-trace',
    ))
    const header = root.closest('.experience-page')?.querySelector<HTMLElement>('.experience-header')
    if (header) bars.push(header)
    const measure = () => {
      const base = root.getBoundingClientRect()
      controls.current = bars.map(el => {
        const r = el.getBoundingClientRect()
        return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }
      }).filter(b => b.w && b.h)
      for (const item of items) {
        item.w = item.label.offsetWidth
        item.h = item.label.offsetHeight
      }
      invalidate()
    }
    const observer = new ResizeObserver(measure)
    items.forEach(a => observer.observe(a.label))
    bars.forEach(b => observer.observe(b))
    measure()
    return () => { observer.disconnect(); marks.current = [] }
  }, [layer, ids, picked, width, height, invalidate])

  useFrame(({ camera }) => {
    if (!marks.current.length || layer.current?.dataset.selection !== (picked ?? '')) return
    const stage = { width, height, reserved: controls.current.slice() }
    camera.updateMatrixWorld()
    for (const item of marks.current) {
      const p = positionPin(point.current, item.id).project(camera)
      item.ring = visible(item.id, camera.position) && p.z >= -1 && p.z <= 1
        ? ringAt(stage, Math.round((1 + p.x) * width / 2), Math.round((1 - p.y) * height / 2))
        : null
    }
    for (const item of marks.current) {
      const { group, label, line, ring } = item
      group.style.visibility = ring ? 'visible' : 'hidden'
      if (!ring) continue
      const { x, y, dx, dy } = ring
      group.style.transform = 'translate(' + x + 'px,' + y + 'px)'
      line.style.transform = 'rotate(' + Math.atan2(-dy, -dx) + 'rad) scaleX(' + Math.hypot(dx, dy) + ')'
      item.labelAt = labelAt(stage, item.id, x, y, item.w, item.h, item.labelAt?.side)
      const spot = item.labelAt
      label.style.visibility = spot ? '' : 'hidden'
      if (spot) label.style.transform = 'translate(' + spot.dx + 'px,' + spot.dy + 'px)'
    }
  }, -.5)
  return null
}
