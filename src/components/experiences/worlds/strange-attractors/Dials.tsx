import { useRef, type PointerEvent } from 'react'
import { Slider } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { DIALS, KNOBS, type Knob, type Rules } from './model'
import { letters, scales, type Shape } from './collection'

export const digit = (v: number) => v === 8 / 3 ? '8/3' : v === -8 / 7 ? '−8/7' : String(v)
const ARC = 2.3
type Contact = { id: number; x: number; y: number; start: number; at: number; handle: boolean; axis?: 'x' | 'y' }

function Wheel({ name, value, change, shape }: { name: Knob; shape?: Shape; value: number; change: (i: number) => void }) {
  const tx = useExperienceI18n()
  const label = { sigma: tx('左侧旋钮'), rho: tx('中间旋钮'), beta: tx('右侧旋钮') }[name]
  const touch = useRef<Contact | null>(null)
  const symbols = letters[shape ?? 'lorenz']
  const stops = (shape ? scales[shape] : DIALS)[name], index = stops.indexOf(value), last = stops.length - 1
  function place(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width - .5, y = (e.clientY - box.top) / box.height - .5
    const angle = Math.atan2(x, -y)
    return { onRim: Math.hypot(x, y) > .32, index: Math.round((Math.max(-1, Math.min(1, angle / ARC)) + 1) * last / 2) }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || touch.current) return
    e.preventDefault()
    e.currentTarget.querySelector('input')?.focus({ preventScroll: true })
    const { onRim, index: to } = place(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: index, at: onRim ? to : index, handle: !onRim }
    change(onRim ? to : index)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const held = touch.current
    if (!held || held.id !== e.pointerId) return
    const dx = e.clientX - held.x, dy = e.clientY - held.y
    if (!held.axis) {
      if (Math.hypot(dx, dy) < 4) return
      held.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x'
    }
    const amount = (held.axis === 'y' ? -dy : dx) / Math.max(12, e.currentTarget.clientWidth * .17)
    const to = held.handle ? Math.max(0, Math.min(last, held.start + Math.round(amount))) : place(e).index
    // There is a hard stop on either side of the gap at six o'clock.
    if (!held.handle && Math.abs(to - held.at) > last * .75) return
    if (to !== held.at) { held.at = to; change(to) }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const held = touch.current
    if (!held || held.id !== e.pointerId) return
    if (!held.axis && held.handle) {
      const box = e.currentTarget.getBoundingClientRect()
      const left = held.x < box.left + .42 * box.width
      change(index === last ? index - 1 : left && index > 0 ? index - 1 : index + 1)
    }
    touch.current = null
  }
  const readout = symbols[name] + ' = ' + digit(value)
  return (
    <div className="sa-wheel" data-dial={name} title={readout} onPointerDown={down} onPointerMove={move}
      onPointerUp={up} onLostPointerCapture={() => { touch.current = null }}>
      <span aria-hidden="true">{symbols[name]}</span>
      <i aria-hidden="true" style={{ transform: `rotate(${ARC * (2 * index / last - 1)}rad)` }} />
      <Slider label={label + ' ' + symbols[name]} readout={readout} value={index} min={0} max={last} step={1} onChange={change} />
    </div>
  )
}

export function Dials({ rules, adjust, shape }: { rules: Rules; shape?: Shape; adjust: (key: Knob, index: number) => void }) {
  return (
    <div className="sa-instrument" data-experience-overlay="true">
      {KNOBS.map(name => <Wheel shape={shape} key={name} name={name} value={rules[name]} change={i => adjust(name, i)} />)}
    </div>
  )
}
