import { useRef, type RefObject } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import type { Director, View } from './director'
import { TARGET, type Lab, type Plan } from './model'

export const HELD: Record<Lab, string> = { delay: '行李车', fuel: '加油车' }
const GRIP: Record<Lab, string> = { delay: '按住行李车', fuel: '按住加油车' }
/** The three things that might have to wait, each pinned to its place on the
 * stand. The one being held carries its own count, so it is left out here. */
export const WAITS = [
  { id: 'fuel', at: 'fuel', name: '加油', late: (p: Plan) => p.fuel - 26, lab: 'delay' },
  { id: 'bags', at: 'cart', name: '行李', late: (p: Plan) => p.bags - 38, lab: 'fuel' },
  { id: 'board', at: 'bridge', name: '登机', late: (p: Plan) => p.boarding - 28, lab: null },
  { id: 'push', at: 'aircraft', name: '推出', late: (p: Plan) => p.push - TARGET, lab: null },
] as const

/** Press and stay. A pointer, the space bar and Enter all hold; a device that
 * can only click holds for five minutes at a time. */
export function Hold({ director, view, plan, box }: { director: Director; view: View; plan: Plan; box: RefObject<HTMLDivElement | null> }) {
  const tx = useExperienceI18n()
  const step = view.step as Lab
  const handled = useRef(false)
  const minutes = Math.round(view.delay)
  const late = (n: number) => tx('晚 {n} 分钟').replace('{n}', String(Math.round(n)))
  const down = () => { handled.current = true; director.grab(true) }
  const up = () => { if (director.view.held) director.grab(false) }
  return <div ref={box} className="airport-marks" data-experience-overlay="true">
    <button type="button" className="airport-hold" data-lab={step} data-held={view.held || undefined} data-tried={view.tried || undefined}
      aria-label={tx(GRIP[step])} aria-pressed={view.held}
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); down() }}
      onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onBlur={up}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) down() }}
      onKeyUp={e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); up(); handled.current = false }}
      onClick={() => { if (!handled.current) director.lean(5); handled.current = false }}>
      <i aria-hidden="true" />
      <span>{minutes ? late(minutes) : tx(GRIP[step])}</span>
    </button>
    {WAITS.map(({ id, name, late: by, lab }) => {
      const n = by(plan), waits = n >= .5
      return <p key={id} className="airport-wait" data-late={waits || undefined}
        hidden={!view.tried || !view.delay || (lab !== null && lab !== step)}>
        {tx(name)}<b>{waits ? late(n) : tx('照常')}</b>
      </p>
    })}
  </div>
}
