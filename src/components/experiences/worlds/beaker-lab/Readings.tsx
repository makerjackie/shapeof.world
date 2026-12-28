import type { CSSProperties } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { Tabs } from '~/components/experiences/world-kit'
import { indicator } from './chemistry/equilibrium'
import { CALCITE_MASS } from './chemistry/ledger'
import { current } from './bench'
import { mass, quantity } from './words'
import type { Runner, View } from './runner'
import type { LabFrame } from './frame'

export type Controls = { lab: Runner; ui: View }

/** One bar for every portion poured in: how much new snow it brought. */
export function Falls({ ui }: Pick<Controls, 'ui'>) {
  const tx = useExperienceI18n()
  const doses = ui.bench[ui.cup]!.changes.slice(-22)
  if (!doses.length) return null
  const top = Math.max(2.8, ...doses.map(d => d.solid / d.ml * CALCITE_MASS))
  const room = Math.max(14, doses.length), step = 240 / room
  return <figure className="bl-falls">
    <svg viewBox="0 0 240 58" preserveAspectRatio="xMinYMax meet" role="img" aria-label={tx('每倒一份，添了多少雪')}>
      <path d="M0 57H240" stroke="currentColor" opacity=".5"/>
      {doses.map((d, i) => {
        const h = Math.max(1.4, 52 * Math.max(0, d.solid / d.ml * CALCITE_MASS) / top)
        return <rect key={i} className={d.reagent === 'calcium' ? 'is-second' : undefined}
          x={i * step + step * .14} width={step * .72} y={56 - h} height={h} rx="1.6"/>
      })}
    </svg>
    <figcaption>{tx('每倒一份，添了多少雪')}</figcaption>
  </figure>
}

const strip = 'linear-gradient(90deg,' + Array.from({ length: 11 }, (_, i) => indicator(i + 2) + ' ' + i * 10 + '%').join(',') + ')'
/** Where the liquid stands on the colour scale of red cabbage water. */
export function Scale({ ph }: { ph: number }) {
  return <span className="bl-scale" aria-hidden="true" style={{ background: strip }}>
    <i style={{ left: Math.min(100, Math.max(0, (ph - 2) * 10)) + '%' }}/>
  </span>
}

/** The only number on the bench. It opens the card about it. */
export function UnderGlass({ ui, lab, frame }: Controls & { frame: LabFrame }) {
  const tx = useExperienceI18n()
  const b = ui.bench, { cx, bottom, width } = frame.active
  const [name, value] = quantity(ui, ui.reading)
  if (b.B) return <div className="bl-pair" data-experience-overlay="true">
    <Tabs label={tx('切换烧杯')} value={ui.cup} onChange={id => lab.select(id as 'A' | 'B')}
      tabs={(['A', 'B'] as const).map(id => ({ id,
        label: tx(id === 'A' ? '现在这杯' : b.comparison === 'snapshot' ? '留的样' : '另一杯') + ' · ' + quantity(ui, current(b, id).reading)[1] }))} />
  </div>
  // Nothing has formed yet, so there is nothing to weigh.
  if (b.mode === 'snow' && !ui.reading.solidMg || b.mode === 'gas' && !ui.reading.escapedMg) return null
  return <button type="button" className="bl-reading" data-experience-overlay="true" style={{ '--x': cx + 'px', '--y': bottom + 'px', '--w': width + 'px' } as CSSProperties}
    aria-label={tx(name) + ' ' + value + ', ' + tx('怎么回事')} onClick={() => lab.toggle('facts')}>
    <small>{tx(name)}</small><strong>{value}</strong>
    {b.mode === 'ph' && ui.indicator && <Scale ph={ui.reading.ph!} />}
  </button>
}

/** The bottles are painted on the canvas. These buttons lie over them, for the keyboard and for screen readers. */
export function BottleButtons({ frame, pour }: { frame: LabFrame; pour: (id: string) => void }) {
  const tx = useExperienceI18n()
  return <>{(frame.bottles ?? []).map(b => <button key={b.id} type="button" className="bl-bottle" data-id={b.id} data-experience-overlay="true"
    style={{ left: b.x - b.width / 2, top: b.base - b.height, width: b.width, height: b.height }}
    aria-label={tx('倒一份') + ' ' + b.name + ' ' + b.formula}
    onClick={event => { if (event.detail === 0) pour(b.id) }} />)}</>
}

export function Rows({ data }: { data: ReadonlyArray<readonly [name: string, value: string]> }) {
  return <dl className="bl-rows">{data.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
export { mass }
