import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { FIELDS, explainReading, type Reading, type Slice } from '../fields'

/** The cut through the fire. One temperature and one sentence for the point under the finger; the rest is folded away. */
export function InspectionPanel({ slice, reading, saved, pair, blue, onSlice, onSave, onClear, onBlue, onCompare, onModel, onMolecules, onClose }: {
  slice: Slice; reading: Reading | null; saved: Reading | null; pair: { yellow: Reading; base: Reading } | null; blue: boolean
  onSlice(patch: Partial<Slice>): void; onSave(): void; onClear(): void; onBlue(): void
  onCompare(id: 'yellow' | 'root'): void; onModel(): void; onMolecules(): void; onClose(): void
}) {
  const tx = useExperienceI18n()
  const field = FIELDS.find(f => f.id === slice.field)!, gas = reading && !reading.solid ? reading : null
  const degrees = (r: Reading) => Math.round(r.celsius) + ' °C'
  return <Card title={gas ? degrees(gas) : tx('点一下切面')} onClose={onClose} closeLabel={tx('关闭剖面')}
    kicker={pair ? tx('黄色火焰') + ' ' + degrees(pair.yellow) + ' · ' + tx('火根') + ' ' + degrees(pair.base) : undefined}>
    <p>{tx(reading ? explainReading(reading) : '亮的地方不一定最热。点几处比一比。')}</p>
    <div>
      <div className="cf-colorbar" style={{ background: 'linear-gradient(90deg,' + field.colors.join(',') + ')' }}/>
      <div className="cf-scale"><span>{field.min}</span><span>{tx(field.label)} · {field.unit}</span><span>≥ {field.max}</span></div>
    </div>
    <div className="cf-row">
      <button type="button" onClick={() => onCompare('yellow')}>{tx('黄色火焰')}</button>
      <button type="button" onClick={() => onCompare('root')}>{tx('火根')}</button>
      {gas && <button type="button" onClick={onMolecules}>{tx('放大看分子')}</button>}
    </div>
    <details className="cf-details"><summary>{tx('更多')}</summary>
      <label>{tx('切面上画什么')}<select value={slice.field} onChange={e => onSlice({ field: e.target.value as Slice['field'] })}>
        {FIELDS.map(f => <option key={f.id} value={f.id}>{tx(f.label)}</option>)}</select></label>
      <div className="cf-row">
        <button type="button" aria-pressed={!slice.horizontal} onClick={() => onSlice({ horizontal: false, offset: 0 })}>{tx('竖切')}</button>
        <button type="button" aria-pressed={slice.horizontal} onClick={() => onSlice({ horizontal: true, offset: .3 })}>{tx('横切')}</button>
        <button type="button" aria-pressed={!slice.cut} onClick={() => onSlice({ cut: !slice.cut })}>{tx('叠加')}</button>
        <button type="button" aria-pressed={blue} onClick={onBlue}>{tx('蓝光增强显示')} ×40</button>
      </div>
      <label>{tx('移动剖面')}<input type="range" min={slice.horizontal ? .03 : -.55} max={slice.horizontal ? 1.5 : .55} step={.01}
        value={slice.offset} onChange={e => onSlice({ offset: Number(e.target.value) })}/></label>
      {gas && <dl>
        <div><dt>{tx('烟炱')}</dt><dd>{gas.soot.toFixed(2)} ppm</dd></div>
        <div><dt>{tx('燃料气')}</dt><dd>{(gas.fuel * 100).toFixed(1)} %</dd></div>
        <div><dt>{tx('速度')}</dt><dd>{gas.speed.toFixed(1)} m/s</dd></div>
      </dl>}
      {saved ? <p>{tx('对照点')} {degrees(saved)} <button type="button" className="cf-link" onClick={onClear}>{tx('清除对照点')}</button></p>
        : gas && <button type="button" className="cf-link" onClick={onSave}>{tx('留下对照点')}</button>}
      <button type="button" className="cf-link" onClick={onModel}>{tx('哪些是算出来的，哪些是示意')}</button>
    </details>
  </Card>
}
