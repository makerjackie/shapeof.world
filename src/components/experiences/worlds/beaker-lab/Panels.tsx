import {
  ArrowsClockwise, ArrowsSplit, Flask, Drop, Eye, Eyedropper, MagnifyingGlassPlus, Scales, Stop, WaveSine,
} from '@phosphor-icons/react'
import { usePanel } from './usePanel'
import { Action, Card, Slider, Tabs } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { Picker } from './Atlas'
import type { ReactionId } from './chemistry/atlas'
import { current, MIN_DOSE_ML, reagents } from './bench'
import { canAdd, FEED_MOLAR, START_MOLAR, type Reagent } from './model'
import { format, formulas, ionName, names, quantity } from './words'
import { Indicator, mmol, Weigh, YieldCurve, type Controls } from './Readings'

const starters = { snow: 'calcium', gas: 'bicarbonate', ph: 'acid', blank: 'salt' } as const

function Reagents({ ui, lab }: Controls) {
  const tx = useExperienceI18n()
  const stock = ui.bench[ui.cup]!
  const supported = (r: Reagent) => canAdd(stock.sample, r)
  const ordered = [...reagents].sort((a, b) => Number(supported(b)) - Number(supported(a)))
  const invalid = lab.invalid()
  return <>
    <label className="bl-field">
      <span>{tx('滴管')}</span>
      <select value={ui.reagent} aria-label={tx('选择试剂')} onChange={e => lab.choose(e.target.value as Reagent)}>
        {ordered.map(k => <option key={k} value={k}>{tx(names[k])}{!supported(k) ? ' · ' + tx('未模拟') : ''}</option>)}
      </select>
    </label>
    <div className="bl-field"><span>{tx('每滴代表')}</span><b>{format(ui.amount)} mL</b></div>
    <Slider label={tx('每滴体积')} min={MIN_DOSE_ML} max={5} step={MIN_DOSE_ML} value={ui.amount} readout={format(ui.amount) + ' mL'} onChange={value => lab.amount(value)} />
    <div className="bl-actions">
      <Action outline icon={Drop} onClick={() => lab.drop()}>{tx('滴一滴')}</Action>
      <Action icon={ui.flowing ? Stop : WaveSine} onClick={() => ui.flowing ? lab.stopFlow() : lab.startFlow()}>
        {tx(ui.flowing ? '停止滴加' : '连续滴加')}
      </Action>
      <Action icon={Eyedropper} onClick={() => lab.drop('water', 5)}>{tx('加水')} 5 mL</Action>
      <Action icon={ArrowsClockwise} onClick={() => lab.edit({ type: 'stir', cup: ui.cup })}>{tx('轻搅')}</Action>
    </div>
    {invalid === 'unmodeled' && <p className="bl-warn">{tx('未模拟这种组合，杯中没有变化。')}</p>}
    <small>{tx('每滴是一份虚拟加料，外观已放大。')} {ui.reagent !== 'water' && <>{formulas[ui.reagent]} · {FEED_MOLAR * 1000} mmol/L</>}</small>
    {ui.bench.mode === 'snow' && ui.reagent === 'carbonate' && !ui.reading.solid &&
      <small>{tx('把每滴调到最小，比较第一滴和第二滴。')}</small>}
    <div className="bl-link">
      <Action icon={MagnifyingGlassPlus} onClick={() => lab.zoom(true)}>{tx('微观观察')}</Action>
      <Action icon={Scales} onClick={() => lab.toggle('compare')}>{tx('留样与分杯')}</Action>
      <Action icon={Flask} onClick={() => lab.toggle('reactions')}>{tx('常见反应')}</Action>
    </div>
  </>
}

function Compare({ ui, lab }: Controls) {
  const tx = useExperienceI18n(), b = ui.bench, stock = starters[b.mode]
  const differentAdditions = b.B && b.A.changes.length !== b.B.changes.length
  return <>
    {b.comparison === 'split' ? <>
      <p>{tx('两杯都能加料。起始量、加料与此前逸出量各分一半。')}</p>
      <Tabs label={tx('切换烧杯')} value={ui.cup} tabs={[{ id:'A', label:'A' },{ id:'B', label:'B' }]} onChange={id => lab.select(id as 'A' | 'B')} />
      <div className="bl-field"><span>{tx('转移体积')}</span><b>{format(ui.reading.transferMl, 3)} mL</b></div>
      <div className="bl-field"><span>{tx('两杯合计')}</span><b>{format(b.A.reading.volume + b.B!.reading.volume, 3)} mL</b></div>
    </> : <>
      {b.comparison === 'snapshot' ? <>
        <p>{tx('B 只作对照，不计入总量。试着改变 A 杯。')}</p>
        <small>{tx('起始浓度')} · {formulas[stock]}</small>
        <div className="bl-field"><span>A · {format(1000 * START_MOLAR * b.strength)} mmol/L</span><b>{quantity(ui, current(b, 'A').reading)}</b></div>
        <div className="bl-field"><span>{tx('对照快照')} · {format(1000 * START_MOLAR * b.B!.sample.strength)} mmol/L</span><b>{quantity(ui, b.B!.reading)}</b></div>
        {differentAdditions && <div className="bl-choice">
          <small>{tx('加料不同。只比起始浓度时，先更新快照。')}</small>
          <Action outline icon={Eye} onClick={() => lab.edit({ type: 'snapshot' })}>{tx('用当前 A 杯更新快照')}</Action>
        </div>}
        <Action icon={Eye} onClick={() => lab.edit({ type: 'release' })}>{tx('收起快照')}</Action>
      </> : <>
        <div className="bl-choice"><Action outline icon={Eye} onClick={() => lab.edit({ type:'snapshot' })}>{tx('保留对照快照')}</Action>
          <small>{tx('冻结此刻的副本，原杯不减少。')}</small></div>
        <div className="bl-choice"><Action outline icon={ArrowsSplit} onClick={() => lab.edit({ type:'split' })}>{tx('均分成两杯')}</Action>
          <small>{tx('按均匀混合，液体和固体各分一半。')}</small></div>
      </>}
      <div className="bl-field"><span>{tx('起始用量')} · {formulas[stock]}</span><b>{format(START_MOLAR * 1000 * b.strength)} mmol/L</b></div>
      <Tabs label={tx('初始溶质倍数')} value={String(b.strength)}
        tabs={['0.5','1','2'].map(id => ({ id, label:id + ' ×' }))} onChange={id => lab.strength(Number(id) as .5 | 1 | 2)} />
      <small>{tx('只改起始浓度，重算 A 杯。')}</small>
    </>}
  </>
}

function Facts({ ui, lab }: Controls) {
  const tx = useExperienceI18n(), a = ui.reading, b = ui.bench
  const rows = (data: [string,string][]) => <dl className="bl-facts">{data.map(([name, value]) =>
    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
  return <>
    {b.mode === 'snow' && <>
      <strong className="bl-equation">Ca²⁺ + CO₃²⁻ → CaCO₃(s)</strong>
      <p>{tx('每个钙离子配一个碳酸根。钠、氯离子留在水里。')}</p>
      <YieldCurve key={ui.cup} ui={ui} explore />
      <details className="bl-chemistry">
        <summary>{tx('当前杯中的物种与平衡')}</summary>
        {rows([[tx('投入的钙'), mmol(a.calcium)], [tx('投入的碳酸盐'), mmol(a.carbonate)],
          [tx('计量上限'), mmol(Math.min(a.calcium, a.carbonate))], ['CaCO₃(s)', mmol(a.solid)],
          ['Ca²⁺(aq)', mmol(a.ions.Ca)], ['CO₃²⁻(aq)', mmol(a.ions.CO3)],
          ['HCO₃⁻(aq)', mmol(a.species.HCO3)], ['CO₂*(aq)', mmol(a.species.CO2aq)],
          ['CaCO₃⁰(aq)', mmol(a.species.CaCO3aq)], ['CaHCO₃⁺(aq)', mmol(a.species.CaHCO3)],
          ['Na⁺(aq)', mmol(a.ions.Na)], ['Cl⁻(aq)', mmol(a.ions.Cl)]])}
        <small>{tx('无机碳还包括碳酸氢根、溶解的二氧化碳和离子对。两种离子对各含一个钙和一个碳。')}</small>
        <small>{tx('25 °C 方解石，Ksp ≈ 3.31 × 10⁻⁹。计入碳酸解离和钙离子对，未饱和不析出。')}</small>
        <small>{tx('Q 为游离钙离子与碳酸根的活度积。Q/Ksp < 1 未饱和，有固体共存时等于 1。')}</small>
      </details>
    </>}
    {b.mode === 'gas' && <>
      <strong className="bl-equation">CH₃COOH + HCO₃⁻ → CH₃COO⁻ + CO₂ + H₂O</strong>
      <Weigh lab={lab} ui={ui} />
      {rows([[tx('生成的 CO₂'), mmol(a.generated)], [tx('仍在杯中'), mmol(a.gas)], [tx('已逸出'), mmol(a.escaped)],
        [tx('杯中碳原子'), mmol(a.carbonInCup)], [tx('全部碳原子'), mmol(a.carbonTotal)]])}
      <p>{tx('二氧化碳先停留再逸出。醋酸的两个碳也计入总数。')}</p>
      <small>{tx('按开放体系计量终点估算，逸出时间常数示意为 4 秒。稀溶液也能扩散放气。')}</small>
      <small>{tx('天平计水和溶质，不含玻璃。密度约 1 g/mL。')}</small>
    </>}
    {b.mode === 'ph' && <>
      <strong className="bl-equation">CH₃COOH + OH⁻ → CH₃COO⁻ + H₂O</strong>
      <Indicator ui={ui} lab={lab} />
      {rows([['CH₃COOH', mmol(a.species.HAc)], ['CH₃COO⁻', mmol(a.species.Ac)], ['H₃O⁺', mmol(a.species.H3O)], ['OH⁻', mmol(a.species.OH)]])}
      <p>{tx('甲基红在 pH 4.4 至 6.0 由红转黄。微酸也能显黄。')}</p>
      <small>{tx('25 °C，每次按醋酸和水的解离重算 pH。开关指示色不改变组成。')}</small>
    </>}
    {b.mode === 'blank' && <>
      <strong className="bl-equation">NaCl(s) → Na⁺(aq) + Cl⁻(aq)</strong>
      <p>{tx('这是盐溶解的回放。杯里已有盐水，加水只会稀释。')}</p>
      {rows([['Na⁺', mmol(a.ions.Na)], ['Cl⁻', mmol(a.ions.Cl)], [tx('盐的浓度'), format(a.salt * 1000 / a.volume) + ' mmol/L']])}
    </>}
    <details>
      <summary>{tx('查看加料记录')}</summary>
      {rows([[tx('起始溶液'), formulas[starters[b.mode]] + ' · ' + format(a.initialMg / 1000) + ' mL'],
        ...reagents.filter(r => a.added[r] > 0).map((r): [string,string] => [formulas[r], format(a.added[r], 3) + ' mL']),
        [tx('杯中体积'), format(a.volume, 3) + ' mL']])}
      <small>{tx('时间、液滴、沉降和分子尺度均为示意。')}</small>
    </details>
  </>
}

function Particle({ ui }: Pick<Controls, 'ui'>) {
  const tx = useExperienceI18n(), a = ui.reading, t = ui.lens.track
  return <>
    {t === 'C' ? <>
      <div className="bl-field"><span>HCO₃⁻</span><b>{mmol(a.ions.C)}</b></div>
      <div className="bl-field"><span>CO₂ · {tx('仍在杯中')}</span><b>{mmol(a.gas)}</b></div>
      <div className="bl-field"><span>CO₂ · {tx('已逸出')}</span><b>{mmol(a.escaped)}</b></div>
    </> : <>
      <div className="bl-field"><span>{tx('此刻的游离量')}</span><b>{mmol(a.ions[t])}</b></div>
      {(t === 'Ca' || t === 'CO3') && <div className="bl-field"><span>CaCO₃(s)</span><b>{mmol(a.solid)}</b></div>}
    </>}
    <small>{tx('读数取自暂停的整杯。粒子大小、数量和速度为示意。')}</small>
  </>
}

export function Panels(props: Controls & { choose: (id:ReactionId) => void }) {
  const tx = useExperienceI18n(), { lab, ui } = props
  const ref = usePanel(ui.panel)
  const tab = ui.panel
  if (!tab) return null
  const titles = { reactions: tx('常见反应'), bench: tx('自由加料'), compare: tx('留样与分杯'), facts: tx('看懂读数'), particle: ionName[ui.lens.track] }
  return <div className="bl-panels" data-tab={tab} ref={ref}>
    <Card title={titles[tab]} kicker={ui.cup + '　' + format(ui.reading.volume, 3) + ' mL'} closeLabel={tx('关闭')} onClose={() => lab.toggle(null)}>
      {tab === 'reactions' ? <Picker choose={props.choose}/> : tab === 'bench' ? <Reagents {...props} /> : tab === 'compare' ? <Compare {...props} /> : tab === 'facts' ? <Facts {...props} /> : <Particle {...props} />}
    </Card>
  </div>
}
