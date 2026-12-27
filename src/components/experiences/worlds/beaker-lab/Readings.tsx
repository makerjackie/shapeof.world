import { useId } from 'react'
import { Tabs } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { CALCITE_MASS } from './chemistry/ledger'
import { current } from './bench'
import { acidity, format, quantity } from './words'
import type { Runner, View } from './runner'
import type { LabFrame } from './frame'

export type Controls = { lab: Runner; ui: View }
const mg = (n: number) => n.toFixed(2) + ' mg'
const grams = (n: number) => (n / 1000).toFixed(5) + ' g'
export const mmol = (n: number) => (n > 0 && n < .0001 ? n.toExponential(2) : n.toFixed(4)) + ' mmol'

/** Actual equilibrium results at the sample's own successive additions. */
export function YieldCurve({ ui }: Pick<Controls, 'ui'>) {
  const tx = useExperienceI18n()
  const fill = 'bl-fill-' + useId().replace(/:/g, '')
  const doses = ui.bench[ui.cup]!.changes
  if (!doses.length) return null
  const points = [{ x: 0, y: 0 }]
  for (const d of doses) {
    const last = points.at(-1)!
    points.push({ x: last.x + d.ml, y: Math.max(0, last.y + d.solid * CALCITE_MASS) })
  }
  const maxX = Math.max(12, points.at(-1)!.x), maxY = Math.max(26, ...points.map(p => p.y))
  const coords = points.map(p => [6 + (p.x / maxX) * 248, 58 - (p.y / maxY) * 52])
  const last = coords.at(-1)!, added = doses.at(-1)!.solid * CALCITE_MASS
  const line = 'M' + coords.map(([x, y]) => x.toFixed(2) + ' ' + y.toFixed(2)).join(' L')
  return <div className="bl-curve">
    <div><span>{tx('沉淀')} · CaCO₃</span><strong>{mg(ui.reading.solidMg)}</strong></div>
    <svg viewBox="0 0 260 64" role="img" aria-label={tx('横轴为加料体积，纵轴为实有沉淀质量')}>
      <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="currentColor" stopOpacity=".25" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      <path d="M6 5V58H254" stroke="currentColor" opacity=".28" fill="none"/>
      <path d={line + ' L' + last[0] + ' 58 L6 58 Z'} fill={'url(#' + fill + ')'} />
      <path d={line} stroke="currentColor" fill="none" strokeLinejoin="round" strokeWidth="2" />
      {coords.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === coords.length - 1 ? 3.5 : 1.6} fill="currentColor" />)}
    </svg>
    <div><span>{tx('已加')} {format(points.at(-1)!.x)} mL</span>
      <span>{tx('这一滴')} {added > 0 ? '+' : ''}{Math.abs(added) < .01 ? added.toFixed(3) + ' mg' : mg(added)}</span></div>
  </div>
}

export function Weigh({ ui, lab }: Controls) {
  const tx = useExperienceI18n(), a = ui.reading
  const mass = ui.inclusive ? a.massTotalMg : a.massInCupMg
  return <div className="bl-weigh">
    <Tabs label={tx('称量范围')} value={ui.inclusive ? 'all' : 'cup'} onChange={v => lab.boundary(v === 'all')}
      tabs={[{ id: 'cup', label: tx('只看杯中') }, { id: 'all', label: tx('算上逸出') }]} />
    <output>{grams(mass)}</output>
    <span>{tx('初始')} {format(a.initialMg / 1000)} g　+　{tx('新增')} {format(a.addedMg / 1000)} g</span>
    <span>{tx('已逸出')} {a.escapedMg.toFixed(3)} mg CO₂</span>
  </div>
}

export function Indicator({ ui, lab }: Controls) {
  const tx = useExperienceI18n(), a = ui.reading, ph = a.ph!
  const tone = ph <= 4.4 ? '红色' : ph >= 6 ? '黄色' : '过渡色'
  return <div className="bl-indicator">
    <div><strong>pH {ph.toFixed(2)}</strong><span>{tx(acidity(ph))}{ui.indicator && <> · {tx(tone)}</>}</span></div>
    <div className="bl-range" data-dye={ui.indicator}><i style={{ left: Math.min(100, Math.max(0, ph / 14 * 100)) + '%' }} /></div>
    <div><span>0</span><span>7</span><span>14</span></div>
    <Tabs label={tx('甲基红显示')} value={ui.indicator ? 'on' : 'off'} onChange={v => lab.setIndicator(v === 'on')}
      tabs={[{ id: 'on', label: tx('显示甲基红') }, { id: 'off', label: tx('隐藏') }]} />
  </div>
}

export function UnderGlass({ ui, lab, frame }: Controls & { frame: LabFrame }) {
  const tx = useExperienceI18n()
  const b = ui.bench
  const isRef = b.comparison === 'snapshot'
  const pair = !!b.B
  const narrow = pair && frame.cups.length < 2
  const data = (id: 'A' | 'B') => current(b, id).reading
  const label = (id: 'A' | 'B') => {
    const a = data(id)
    const prefix = pair ? (id === 'B' && isRef ? tx('对照快照') : id) + '  ·  ' : ''
    return prefix + (b.mode === 'gas' ? tx('杯内') + ' ' : '') + quantity(ui, a)
  }
  if (narrow) return <div className="bl-swap" style={{ top: frame.active.bottom + 5 }} data-experience-overlay="true">
    <Tabs label={tx('切换烧杯')} value={ui.cup} onChange={id => lab.select(id as 'A' | 'B')}
      tabs={(['A','B'] as const).map(id => {
        const a = data(id), amount = b.mode === 'ph' ? 'pH ' + a.ph!.toFixed(2) :
          b.mode === 'snow' ? mg(a.solidMg) : b.mode === 'gas' ? a.gas.toFixed(3) + ' mmol' : (1000 * a.salt / a.volume).toFixed(2) + ' mmol/L'
        return { id, label: (id === 'B' && isRef ? tx('对照快照') : id) + ' · ' + amount }
      })} />
  </div>
  return <>{frame.cups.map(c => <button type="button" className="bl-sample" key={c.id} data-experience-overlay="true"
    style={{ left: c.cx, top: c.bottom + 4 }} aria-pressed={pair ? c.id === ui.cup : undefined}
    onClick={() => c.id === ui.cup ? lab.toggle('facts') : lab.select(c.id)}>
    <span>{label(c.id)}</span>
    <small>{format(c.volume)} mL</small>
  </button>)}</>
}
