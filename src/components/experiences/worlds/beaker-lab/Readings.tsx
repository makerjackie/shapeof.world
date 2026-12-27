import { useId, useState } from 'react'
import { Slider, Tabs } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { CALCITE_MASS } from './chemistry/ledger'
import { current, EPS, type Partition } from './bench'
import { FEED_MOLAR } from './model'
import { acidity, format, formulas, quantity, solidMass, gasAmount } from './words'
import type { Runner, View } from './runner'
import type { LabFrame } from './frame'

export type Controls = { lab: Runner; ui: View }
const mg = solidMass
function changeInMass(added: number) {
  return Math.abs(added) < 1e-8 ? '0 mg' : (added > 0 ? '+' : '') +
    (Math.abs(added) < .0005 ? (added * 1000).toPrecision(2) + ' µg' :
      Math.abs(added) < .01 ? added.toFixed(3) + ' mg' : mg(added))
}
const grams = (n: number) => (n / 1000).toFixed(5) + ' g'
export const mmol = (n: number) => (n > 0 && n < .0001 ? n.toExponential(2) : n.toFixed(4)) + ' mmol'

/** Paired bars use one fixed scale for the entire series. A millimole of the
 * solid contains one millimole each of calcium and inorganic carbon. */
function Distribution({ sample, scale }: { sample: Partition; scale: number }) {
  const tx = useExperienceI18n()
  const { solid, calcium, carbonate, saturation } = sample
  const wet = (total: number) => Math.max(0, total - solid)
  const saturated = saturation >= 1 - 1e-8
  const ratio = !saturated && saturation >= .995 ? '<1' :
    saturation > 0 && saturation < .005 ? '<0.01' : saturation.toFixed(2)
  const value = (n: number) => n > 0 && n < .0001 ? '<0.0001' : n.toFixed(4)
  const width = (n: number) => 100 * n / scale + '%'
  const line = (name: string, total: number) => <tbody>
    <tr><th scope="row">{name}</th><td>{value(solid)}</td><td>{value(wet(total))}</td></tr>
    <tr aria-hidden="true"><td colSpan={3}>
      <div className="bl-rail">
        <i style={{ width: width(solid) }} /><i style={{ width: width(wet(total)) }} />
      </div>
    </td></tr>
  </tbody>
  return <section className="bl-distribution" aria-label={tx('这一滴之后，钙和无机碳各去了哪里')}>
    <table aria-label={tx('同一刻度，单位为 mmol')}>
      <thead><tr><th scope="col">mmol</th><th scope="col">{tx('进了固体')}</th><th scope="col">{tx('留在水里')}</th></tr></thead>
      {line(tx('钙'), calcium)}
      {line(tx('无机碳'), carbonate)}
    </table>
    <div className="bl-field"><span>{tx(saturated ? '水相已饱和' : '水相未饱和')}</span><b>Q/Ksp {ratio}</b></div>
  </section>
}

/** The plot is an index into actual additions, not a fitted reaction curve.
 * Its optional scrubber only changes the selected measurement. */
export function YieldCurve({ ui, explore = false }: Pick<Controls, 'ui'> & { explore?: boolean }) {
  const tx = useExperienceI18n()
  const fill = 'bl-fill-' + useId().replace(/:/g, '')
  const [cursor, setCursor] = useState<number | null>(null)
  const doses = ui.bench[ui.cup]!.changes
  if (!doses.length) return null
  const points = [{ x: 0, y: 0 }]
  for (const d of doses) {
    const prev = points.at(-1)!
    points.push({ x: prev.x + d.ml, y: Math.max(0, prev.y + d.solid * CALCITE_MASS) })
  }
  const n = doses.length
  const index = explore && cursor != null ? Math.min(cursor, n) : n
  const dose = doses[index - 1]
  const reading = points[index]
  const simple = doses.every(d => d.reagent === 'carbonate')
  const equivalent = ui.reading.calcium / FEED_MOLAR
  const tiny = points[n].x < .8
  const maxX = Math.max(tiny ? .2 : simple ? equivalent * 1.5 : 12, points[n].x)
  const maxY = Math.max(tiny ? .3 : simple ? ui.reading.calcium * CALCITE_MASS * 1.1 : 26, ...points.map(p => p.y))
  const coords = points.map(p => [6 + (p.x / maxX) * 248, 58 - (p.y / maxY) * 52])
  const end = coords[n], added = dose.solid * CALCITE_MASS
  const line = 'M' + coords.map(([x, y]) => x.toFixed(2) + ' ' + y.toFixed(2)).join(' L')
  const mark = simple && equivalent <= points[n].x + EPS ? 6 + (equivalent / maxX) * 248 : null
  const delta = changeInMass(added)
  const span = Math.max(1, Math.ceil(n / 90))
  const inspect = explore && n > 1
  return <div className="bl-curve">
    <div><span>{inspect ? '#' + index + ' / ' + n + ' · CaCO₃' : tx('沉淀') + ' · CaCO₃'}</span>
      <strong>{mg(reading.y)}</strong></div>
    <svg viewBox="0 0 260 64" role="img" aria-label={tx('横轴为加料体积，纵轴为实有沉淀质量')}>
      <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="currentColor" stopOpacity=".25" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      <path d="M6 5V58H254" stroke="currentColor" opacity=".28" fill="none"/>
      {mark !== null && <g>
        <path d={'M' + mark + ' 6V58'} stroke="currentColor" strokeDasharray="2.5 3" opacity=".58"/>
        <text x={mark > 207 ? mark - 5 : mark + 5} y="52" textAnchor={mark > 207 ? 'end' : 'start'}
          fontSize="11" fill="currentColor">{format(equivalent,3)} mL</text>
      </g>}
      <path d={line + ' L' + end[0] + ' 58 L6 58 Z'} fill={'url(#' + fill + ')'} />
      <path d={line} stroke="currentColor" fill="none" strokeLinejoin="round" strokeWidth="2" />
      {coords.map(([x, y], i) => i % span !== 0 && i !== index && i !== n ? null :
        <circle key={i} cx={x} cy={y} r={i === index ? 3.5 : 1.6} fill="currentColor" />)}
      {inspect && <circle cx={coords[index][0]} cy={coords[index][1]} r="5.5" fill="none" stroke="currentColor" />}
    </svg>
    <div><span>{tx('已加')} {format(reading.x, 3)} mL</span><span>{tx('这一滴')} {delta}</span></div>
    {inspect && <>
      <Slider label={tx('逐滴回看')} min={1} max={n} step={1} value={index}
        readout={'#' + index + ' · ' + mg(reading.y) + ' · ' + delta}
        onChange={i => setCursor(i === n ? null : i)} />
      <small>{formulas[dose.reagent]} · {format(dose.ml, 3)} mL　{tx('回看这一滴的读数，烧杯仍在当前时刻。')}</small>
    </>}
    {explore && dose.partition && <Distribution sample={dose.partition}
      scale={Math.max(ui.reading.calcium, ui.reading.carbonate, EPS)} />}
    {explore && mark !== null && <small>{tx('虚线处，投入的钙和碳酸盐等量。达到平衡后仍有一部分溶在水里。')}</small>}
  </div>
}

export function Weigh({ ui, lab }: Controls) {
  const tx = useExperienceI18n(), a = ui.reading
  const mass = ui.inclusive ? a.massTotalMg : a.massInCupMg
  return <div className="bl-weigh">
    <Tabs label={tx('称量范围')} value={ui.inclusive ? 'all' : 'cup'} onChange={v => lab.boundary(v === 'all')}
      tabs={[{ id: 'cup', label: tx('只看杯中') }, { id: 'all', label: tx('算上逸出') }]} />
    <output>{grams(mass)}</output>
    <span>{tx('初始')} {format(a.initialMg / 1000, 3)} g　+　{tx('新增')} {format(a.addedMg / 1000, 3)} g</span>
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
  const incremental = !pair && ui.stop === 'snow' && b.A.changes.length > 1 ? b.A.changes.at(-1) : undefined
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
          b.mode === 'snow' ? mg(a.solidMg) : b.mode === 'gas' ? gasAmount(a.gas) : (1000 * a.salt / a.volume).toFixed(2) + ' mmol/L'
        return { id, label: (id === 'B' && isRef ? tx('对照快照') : id) + ' · ' + amount }
      })} />
  </div>
  return <>{frame.cups.map(c => <button type="button" className="bl-sample" key={c.id} data-experience-overlay="true"
    style={{ left: c.cx, top: c.bottom + 4 }} aria-pressed={pair ? c.id === ui.cup : undefined}
    onClick={() => c.id === ui.cup ? lab.toggle('facts') : lab.select(c.id)}>
    <span>{label(c.id)}</span>
    {incremental && <small className="bl-gain">{tx('这一滴')} {changeInMass(incremental.solid * CALCITE_MASS)}</small>}
    <small>{format(c.volume, 3)} mL</small>
  </button>)}</>
}
