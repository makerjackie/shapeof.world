import { useMemo, useState } from 'react'
import { Eye } from '@phosphor-icons/react'
import { Action, Slider } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { CAPACITY, CLOSE, clamp, clock, sample, type Day } from './model'
import type { MarketSession } from './tour'

const minutes = CLOSE / 60

/** One sample per minute for the two small plots only. The receipt and all
 * visits use the full event log, including changes between these samples. */
function timeline(day: Day) {
  const shelf: number[] = [],
    waiting: number[] = []
  for (let minute = 0; minute <= minutes; minute++) {
    const row = sample(day, minute * 60)
    shelf.push(row.shelf)
    waiting.push(row.waiting)
  }
  return { shelf, waiting }
}

function ordinate(n: number, max: number) {
  return 56 - (52 * n) / max
}

function series(values: number[], max: number) {
  let path = 'M0 ' + ordinate(values[0], max).toFixed(1)
  for (let i = 1; i < values.length; i++) {
    if (values[i] !== values[i - 1]) path += 'H' + i + 'V' + ordinate(values[i], max).toFixed(1)
  }
  return path + 'H' + minutes
}

type PlotProps = { title: string; a: number[]; b: number[]; max: number; at: number; seek: (v: number) => void }

function Plot({ title, a, b, max, at, seek }: PlotProps) {
  const paths = useMemo(() => [series(a, max), series(b, max)], [a, b, max])
  function locate(el: SVGSVGElement, x: number) {
    const box = el.getBoundingClientRect()
    seek(Math.round(clamp((x - box.left) / box.width) * minutes))
  }
  return (
    <section className="sm-plot">
      <div>
        <span>{title}</span>
        <output className="sm-a">A · {a[at]}</output>
        <output className="sm-b">B · {b[at]}</output>
      </div>
      <svg
        viewBox="0 0 720 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          locate(e.currentTarget, e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) locate(e.currentTarget, e.clientX)
        }}
      >
        <path className="sm-lattice" d="M0 4H720M0 30H720M0 56H720M180 0V60M360 0V60M540 0V60" />
        <path className="sm-a" d={paths[0]} />
        <path className="sm-b" d={paths[1]} />
        <path className="sm-marker" d={'M' + at + ' 0V60'} />
      </svg>
    </section>
  )
}

export function History({ session: v, visit }: { session: MarketSession; visit: (t: number) => void }) {
  const tx = useExperienceI18n()
  const a = useMemo(() => timeline(v.base.day), [v.base.day])
  const b = useMemo(() => timeline(v.work.day), [v.work.day])
  const [at, seek] = useState(() => Math.floor(v.base.empty / 60))
  const time = clock(at * 60)
  const max = useMemo(() => Math.max(4, ...a.waiting, ...b.waiting), [a, b])
  return (
    <div className="sm-history">
      <div className="sm-history-head">
        <small>{tx('每分钟取样 · 拖动看变化')}</small>
        <b>{time}</b>
      </div>
      <Plot title={tx('在架鲜奶（盒）')} a={a.shelf} b={b.shelf} max={CAPACITY} at={at} seek={seek} />
      <Plot title={tx('排队人数')} a={a.waiting} b={b.waiting} max={max} at={at} seek={seek} />
      <Slider label={tx('对照时刻')} value={at} max={minutes} step={1} readout={time} onChange={seek} />
      <div className="sm-hours">
        <span>08:00</span>
        <span>11:00</span>
        <span>14:00</span>
        <span>17:00</span>
        <span>20:00</span>
      </div>
      <Action outline icon={Eye} onClick={() => visit(at * 60)}>
        {tx('回卖场看这一刻')}
      </Action>
    </div>
  )
}
