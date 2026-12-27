import { useState, type CSSProperties } from 'react'
import { ArrowsHorizontal } from '@phosphor-icons/react'
import { inspect, lines, nearest, xPercent, type Round } from './SpectrumModel'

// Colours only identify a rough spectral region. Every mark has the same
// opacity, width and envelope, independent of NIST's intensity column.
function paint(nm: number) {
  if (nm < 430) return '#b089ff'
  if (nm < 470) return '#799cff'
  if (nm < 505) return '#4be1ff'
  if (nm < 560) return '#7cff94'
  if (nm < 595) return '#ffce55'
  if (nm < 650) return '#ff754d'
  return '#ff5363'
}

export function SpectrumScope({ round, select, en }: {
  round: Round
  select: (index: number) => void
  en: boolean
}) {
  const [drag, setDrag] = useState<number | null>(null)
  const { reference, comparison, gas } = inspect(round)
  const { line, slot } = round
  const tube = 'ABC'[slot] ?? '—'
  const nm = reference[line]
  const pair = comparison?.pairs[line]
  const measure = (element: HTMLElement, x: number) => {
    const rect = element.getBoundingClientRect()
    const pos = Math.max(0, Math.min(100, (x - rect.left) * 100 / rect.width))
    setDrag(pos)
    select(nearest(reference, 400 + pos * 3))
  }
  const read = (en ? 'Original ' : '原灯 ') + nm.toFixed(2) + ' nm'
    + (pair ? ' · ' + tube + ' ' + pair.other.toFixed(2) + ' nm · Δ ' + pair.delta.toFixed(2) + ' nm' : '')
  return <div className="sl-scope">
    <div className="sl-labels">
      <span>{en ? 'Original' : '原灯'}<b>{nm.toFixed(2)}</b></span>
      <span>{en ? 'Tube ' : '灯管 '}{tube}<b>{pair ? pair.other.toFixed(2) : '—'}</b></span>
    </div>
    <div className="sl-traces" role="slider" tabIndex={0} aria-label={en ? 'Scan the original lines' : '逐线移动观察窗'}
      aria-valuemin={1} aria-valuemax={reference.length} aria-valuenow={line + 1} aria-valuetext={read}
      onKeyDown={e => {
        const move: Record<string, number> = { Home: 0, End: reference.length - 1,
          ArrowLeft: line - 1, ArrowDown: line - 1, ArrowRight: line + 1, ArrowUp: line + 1 }
        if (!(e.key in move)) return
        e.preventDefault()
        select(Math.min(reference.length - 1, Math.max(0, move[e.key])))
      }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.focus({ preventScroll: true })
        measure(e.currentTarget, e.clientX)
      }}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) measure(e.currentTarget, e.clientX) }}
      onLostPointerCapture={() => setDrag(null)}>
      {[reference, gas ? lines[gas] : []].map((band, row) => <div className="sl-band" key={row}>
        {band.map(value => <i key={value} data-nm={value}
          data-marked={value === (row === 0 ? nm : pair?.other)}
          style={{ left: xPercent(value) + '%', color: paint(value) }}/>)}
      </div>)}
      <div className="sl-ticks" aria-hidden="true">
        {[400,500,600,700].map(v => <span key={v}>{v}</span>)}
      </div>
      <div className="sl-slit" style={{ left: (drag ?? xPercent(nm)) + '%' } as CSSProperties}>
        <ArrowsHorizontal aria-hidden="true"/>
      </div>
    </div>
    <div className="sl-unit">nm</div>
    <output className="sl-delta" aria-live="polite">
      {pair ? 'Δ ' + pair.delta.toFixed(2) + ' nm' : (en ? 'Power a tube' : '点一下灯管')}
    </output>
    <small>{en ? 'Drag across the lines · selected wavelengths' : '拖动观察窗 · 仅选取代表谱线'}</small>
  </div>
}
