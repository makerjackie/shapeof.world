import { useRef } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import type { Slice } from '../fields'

export function PlaneControls({ slice, move }: { slice: Slice; move(offset: number): void }) {
  const tx = useExperienceI18n()
  const drag = useRef<{ x: number; y: number; offset: number } | null>(null)
  const constrain = (v: number) => move(Math.max(slice.horizontal ? .03 : -.55, Math.min(slice.horizontal ? 1.5 : .55, v)))
  return <>
    {slice.enabled && <button className="cf-plane-handle" data-cf-plane-handle aria-label={tx('拖动剖面')}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x:e.clientX, y:e.clientY, offset:slice.offset }
      }}
      onPointerMove={e => {
        const p = drag.current
        if (p) constrain(p.offset + (slice.horizontal ? p.y-e.clientY : e.clientX-p.x)/240)
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onKeyDown={e => {
        if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
          e.preventDefault()
          constrain(slice.offset + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? .02 : -.02))
        }
      }}>{tx('拖动剖面')}</button>}
    <span className="cf-probe-marker" data-cf-probe-marker aria-hidden="true"><i/><b/></span>
  </>
}
