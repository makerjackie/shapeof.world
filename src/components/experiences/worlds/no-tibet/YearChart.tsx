import { useEffect, useRef, type RefObject } from 'react'

/** Twelve months of Jiangnan rain, with the mountains and without. The line follows the clock. */
export function YearChart({ now, flat, clock, months, label, names }: {
  now: readonly number[]
  flat: readonly number[]
  clock: RefObject<{ month: number }>
  months: readonly string[]
  label: string
  names: readonly [string, string]
}) {
  const hand = useRef<SVGLineElement>(null)
  useEffect(() => {
    let frame = 0
    const tick = () => {
      const x = String(10 + ((clock.current.month % 12) + .5) * 23)
      hand.current?.setAttribute('x1', x); hand.current?.setAttribute('x2', x)
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [clock])
  const y = (mm: number) => mm / 8.6 * 92
  return (
    <figure className="nt-chart">
      <svg viewBox="0 0 296 118" role="img" aria-label={label}>
        {now.map((mm, i) => (
          <g key={months[i]}>
            <rect x={12.5 + i * 23} y={98 - y(mm)} width="8.6" height={y(mm)} rx="2" fill="#58b4ff" />
            <rect x={22 + i * 23} y={98 - y(flat[i]!)} width="8.6" height={y(flat[i]!)} rx="2" fill="#ffb468" />
            <text x={21.5 + i * 23} y="112" textAnchor="middle">{i + 1}</text>
          </g>
        ))}
        <line ref={hand} y1="2" y2="100" stroke="#fff" strokeWidth="1.2" opacity=".8" />
      </svg>
      <figcaption><i style={{ background: '#58b4ff' }} />{names[0]}<i style={{ background: '#ffb468' }} />{names[1]}</figcaption>
    </figure>
  )
}
