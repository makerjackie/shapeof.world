import { Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { driveLink, HILL } from '~/lib/drive-compare'
import { adjustRecovery, incomingAmps, limitingCondition, otherWheelKW, type Recovery } from './recovery'

const percent = (soc: number) => Math.round(100 * soc) + '%', degrees = (t: number) => t + '°C'
// Don't round a small but real current down to a flat zero beside a live wire.
const reading = (n: number) => n > 1e-7 && n < .05 ? '<0.1' : n.toFixed(1)
const kw = (n: number) => reading(n) + ' kW', wh = (n: number) => reading(n) + ' Wh', factor = (n: number) => reading(100 * n) + '%'

export function recoverySummary(r: Recovery, tx: (s: string) => string) {
  const { selected: a, reference: b, axis } = r
  return [tx('下坡回收'), percent(a.startSoc), degrees(a.startC), wh(a.recoveredWh), tx('对照'), axis === 'soc' ? percent(b.startSoc) : degrees(b.startC), wh(b.recoveredWh)].join(' · ')
}

/** The visitor's own braking from the downhill challenge, seen from inside the battery. */
export function RecoveryView({ value, onChange }: { value: Recovery; onChange: (next: Recovery) => void }) {
  const tx = useExperienceI18n(), { selected: a, reference: b, axis } = value, { peak, startSoc } = a, cause = limitingCondition(a), diff = a.recoveredWh - b.recoveredWh
  const status = !peak.brakeKW ? tx('未制动') : !cause ? tx(incomingAmps(peak) ? '制动最猛的一刻' : '未充入电池') : tx(cause === 'both' ? '电量和温度都在限制' : cause === 'soc' ? '快充满，收得少' : '温度不合适，收得少')
  const delta = Math.abs(diff) < 1e-7 ? tx('回收相同') : Math.abs(diff) < .05 ? tx('相差不到 0.1 Wh') : tx(diff < 0 ? '少收 {n}' : '多收 {n}').replace('{n}', wh(Math.abs(diff)))
  const text = peak.brakeKW > 0 ? tx(axis === 'temp' ? '电机发电，把锂离子推进石墨。同样的电量，和 {t} 相比{delta}。' : '电机发电，把锂离子推进石墨。同一段下坡，和电量 {soc} 时相比{delta}。').replace('{t}', degrees(b.startC)).replace('{soc}', percent(b.startSoc)).replace('{delta}', delta) : tx('这次全程没有踩刹车，两组都没有回收。')
  return <>
    <WorldTitle className="ev-probe" title={<span aria-live="polite" aria-atomic="true">{tx('下坡回收 {n}').replace('{n}', wh(a.recoveredWh))}</span>} text={text} more={<>
      <div className="ev-probe-at"><span data-limited={peak.limited}>{status}</span></div>
      <dl className="ev-facts" aria-label={tx('制动功率最大时')}>
        <div><dt>{tx('存入电池')}</dt><dd>{reading(peak.regenKW)}<small>kW</small></dd></div>
        <div><dt>{tx('刹车盘发热')}</dt><dd>{reading(peak.frictionKW)}<small>kW</small></dd></div>
        <div><dt>{tx('充入电流')}</dt><dd>{reading(incomingAmps(peak))}<small>A</small></dd></div>
      </dl></>} />
    <Transport label={tx('起始电量')} min={0} max={100} step={1} value={Math.round(startSoc * 100)} onChange={n => onChange(adjustRecovery(value, 'soc', n / 100))} start={tx('起始电量')} readout={percent(startSoc)}
      note={Math.abs(HILL.grade) + '% · ' + HILL.speedKmh + ' km/h · ' + degrees(a.startC)} />
  </>
}

/** Keep the motor's speed limit distinct from what the pack accepts. A column follows one run; only the changed condition heads it. */
export function LimitReading({ value }: { value: Recovery }) {
  const tx = useExperienceI18n(), { selected: a, reference: b, axis } = value, start = (s: Recovery['selected']) => axis === 'temp' ? degrees(s.startC) : percent(s.startSoc)
  const row = (key: keyof typeof a.limits, name: string, format: (n: number) => string) => { const x = format(a.limits[key]), y = format(b.limits[key]); return <tr data-changed={x !== y}><th scope="row">{name}</th><td>{x}</td><td>{y}</td></tr> }
  return <table className="ev-limits" aria-label={tx('同一时刻的发电制动上限')}>
    <thead><tr><th scope="col">{tx(axis === 'temp' ? '初始电池温度' : '起始电量')}</th><th scope="col">{start(a)}</th><th scope="col">{start(b)}</th></tr></thead>
    <tbody>{row('motorKW', tx('电机上限'), kw)}{row('charge', tx('电量系数'), factor)}{row('temperature', tx('温度系数'), factor)}{row('ceilingKW', tx('发电制动上限'), kw)}</tbody>
  </table>
}

/** A wheel-end power balance at one instant. Pack discharge for auxiliaries does not count as power taken from the wheel. */
export function BrakeReading({ value }: { value: Recovery }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), { peak } = value.selected
  return <>
    <dl className="ev-braking-ledger">
      <div><dt>{tx('轮端制动')}</dt><dd>{kw(peak.brakeKW)}</dd></div>
      <div><dt>{tx('存入电池')}</dt><dd>{kw(peak.regenKW)}</dd></div>
      <div><dt>{tx('刹车盘发热')}</dt><dd>{kw(peak.frictionKW)}</dd></div>
      <div><dt>{tx('转换损耗与辅助用电')}</dt><dd>{kw(otherWheelKW(peak))}</dd></div>
    </dl>
    <a href={driveLink('electric-car', locale, value.input, { near: value.selected.startSoc !== HILL.soc, ...(peak.brakeKW > 0 && { at: peak.time }) })}>
      {tx(peak.brakeKW > 0 ? '在两辆车上看这一刻（26 °C，62% 和 98%）' : '用这次制动重放 26°C 的两辆车（62% 和 98%）')}
    </a>
  </>
}
