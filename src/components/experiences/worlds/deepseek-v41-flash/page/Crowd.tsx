import { memo } from 'react'
import { spec } from '../reader'

/** The 384 seats of one layer, 6 people on their feet and the one who never leaves. Tidy rows, a slight curve,
 * no meaning in where anyone sits. */
export const COLUMNS = 24, ROWS = spec.experts / COLUMNS
export function seat(id: number) {
  const row = Math.floor(id / COLUMNS), col = id % COLUMNS, off = (col - (COLUMNS - 1) / 2) / COLUMNS
  return { x: 30 + col * 24 + (row % 2 ? 12 : 0), y: 26 + row * 25 + off * off * 46 }
}
export const person = (x: number, y: number, k = 1) => {
  const n = (v: number) => +v.toFixed(1)
  return `M${n(x - 4.4 * k)} ${n(y - 4 * k)}a${n(4.4 * k)} ${n(4.4 * k)} 0 1 0 ${n(8.8 * k)} 0a${n(4.4 * k)} ${n(4.4 * k)} 0 1 0 ${n(-8.8 * k)} 0Z`
    + `M${n(x - 8 * k)} ${n(y + 10 * k)}c0 ${n(-11 * k)} ${n(16 * k)} ${n(-11 * k)} ${n(16 * k)} 0Z`
}
const everyone = Array.from({ length: spec.experts }, (_, id) => { const { x, y } = seat(id); return person(x, y) }).join('')
const width = 60 + 23 * 24 + 12, height = 26 + ROWS * 25 + 12

export const Crowd = memo(function Crowd({ experts, before, label, always }: {
  experts: readonly number[]
  before: readonly number[] | null
  label: string
  always: string
}) {
  return <div className="dsp-crowd" role="img" aria-label={label}>
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path className="dsp-seats" d={everyone} />
      {before?.filter(id => !experts.includes(id)).map(id => { const { x, y } = seat(id); return <path key={'was' + id} className="dsp-was" d={person(x, y, 1.3)} /> })}
      {experts.map((id, i) => { const { x, y } = seat(id); return <g key={id} data-seat={id} className="dsp-up" style={{ transformOrigin: `${x}px ${y + 10}px`, animationDelay: i * 55 + 'ms' }}>
        <path className="dsp-halo" d={person(x, y - 3, 1.75)} /><path d={person(x, y - 3, 1.75)} />
      </g> })}
    </svg>
    <p className="dsp-always"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={person(12, 11, 1.2)} /></svg>{always}</p>
  </div>
})
