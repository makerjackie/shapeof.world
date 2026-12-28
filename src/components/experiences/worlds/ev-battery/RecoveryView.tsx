import { BatteryCharging } from '@phosphor-icons/react'
import { Action, Slider, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { driveLink, HILL } from '~/lib/drive-compare'
import { adjustRecovery, HIGH_C, incomingAmps, limitingCondition, LOW_C, otherWheelKW, type Recovery } from './recovery'

const percent = (soc:number) => Math.round(100*soc)+'%'
const degrees = (t:number) => t+'°C'
// Don't round a small but real current down to a flat zero beside a live wire.
const reading = (n:number) => n>1e-7 && n<.05 ? '<0.1' : n.toFixed(1)
const kw = (n:number) => reading(n)+' kW'
const wh = (n:number) => reading(n)+' Wh'
const factor = (n:number) => reading(100*n)+'%'

/** Use the same single-factor baseline for the shared caption and the page. */
export function recoverySummary(r:Recovery, tx:(s:string)=>string) {
  const { selected:a, reference:b, axis } = r
  const sample = (soc:number, temp:number, energy:number) =>
    [percent(soc),degrees(temp),wh(energy)].join(' · ')
  return [tx('下坡回收'),sample(a.startSoc,a.startC,a.recoveredWh),
    tx('对照'),axis === 'soc' ? percent(b.startSoc) : degrees(b.startC),wh(b.recoveredWh)].join(' · ')
}

export function RecoveryView({ value, onChange, swap }:{
  value:Recovery
  onChange:(next:Recovery)=>void
  swap:()=>void
}) {
  const tx = useExperienceI18n()
  const { selected:a, reference:b, axis } = value
  const { peak, startSoc, startC } = a
  const cause = limitingCondition(a)
  const status = !peak.brakeKW ? tx('未制动')
    : !cause ? tx(incomingAmps(peak) ? '制动峰值' : '未充入电池')
    : cause==='both' ? tx('电量和温度限流')
    : tx(cause==='soc' ? '近满电限流' : '温度限流')
  const diff = a.recoveredWh-b.recoveredWh
  const delta = Math.abs(diff)<1e-7 ? tx('回收相同')
    : Math.abs(diff)<.05 ? tx('相差不到 0.1 Wh')
    : tx(diff<0 ? '少收 {n}' : '多收 {n}').replace('{n}',wh(Math.abs(diff)))
  const change = axis === 'temp'
    ? tx('电量同为 {soc}，与 {t} 相比{delta}。')
    : tx('温度同为 {t}，与 {soc} 相比{delta}。')
  const text = peak.brakeKW > 0
    ? change.replace('{t}',degrees(b.startC)).replace('{soc}',percent(b.startSoc)).replace('{delta}',delta)
    : tx('这次全程未制动，两组都没有回收。')
  const level = percent(startSoc)
  const next = startSoc === HILL.near ? HILL.soc : HILL.near
  const title = tx('下坡回收 {n}').replace('{n}',wh(a.recoveredWh))
  const meter = (power:number) => ({ width:peak.brakeKW>0 ? 100*power/peak.brakeKW+'%' : '0%' })
  return <>
    <WorldTitle className="ev-probe" title={<span aria-live="polite" aria-atomic="true">{title}</span>}
      text={text} kicker={tx('同一段下坡')+' · '+Math.abs(HILL.grade)+'% · '+HILL.speedKmh+' km/h'}
      more={<>
        <div className="ev-probe-at">
          <span data-limited={peak.limited} title={peak.limited ? tx('回收受限') : undefined}>{status}</span>
          {peak.time.toFixed(1)+' s · '+peak.speedKmh.toFixed(1)+' km/h'}
        </div>
        <dl className="ev-facts" aria-label={tx('制动功率最大时')}>
          <div><dt>{tx('存入电池')}</dt><dd>{reading(peak.regenKW)}<small>kW</small></dd></div>
          <div><dt>{tx('盘上发热')}</dt><dd>{reading(peak.frictionKW)}<small>kW</small></dd></div>
          <div><dt>{tx('充入电流')}</dt><dd>{reading(incomingAmps(peak))}<small>A</small></dd></div>
        </dl>
        <div className="ev-budget" aria-hidden="true">
          <i style={meter(peak.regenKW)}/><i style={meter(peak.frictionKW)}/><i style={meter(otherWheelKW(peak))}/>
        </div>
        <div className="ev-temperature">
          <span aria-hidden="true">{tx('初始电池温度')}</span>
          <Slider label={tx('初始电池温度')} min={LOW_C} max={HIGH_C} step={1} value={startC}
            readout={degrees(startC)} onChange={t=>onChange(adjustRecovery(value,'temp',t))}/>
          <output>{degrees(startC)}</output>
        </div>
      </>}>
      <Action outline icon={BatteryCharging} onClick={swap}>
        {tx('只把电量改为 {n}').replace('{n}',percent(next))}
      </Action>
    </WorldTitle>
    <Transport label={tx('起始电量')} min={0} max={100} step={1} value={Math.round(startSoc*100)}
      onChange={n=>onChange(adjustRecovery(value,'soc',n/100))}
      start={tx('起始电量')} readout={level} note={tx('Wh 计全程回收，kW 和 A 只看制动功率最大的瞬间。')}/>
  </>
}

/** Keep the motor's speed limit distinct from the pack's acceptance.
 * A column follows one run. Only the changed starting condition heads it. */
export function LimitReading({ value }:{ value:Recovery }) {
  const tx = useExperienceI18n()
  const { selected:a, reference:b, axis } = value
  const start = (s:Recovery['selected']) => axis === 'temp' ? degrees(s.startC) : percent(s.startSoc)
  const row = (key:keyof typeof a.limits, name:string, format:(n:number)=>string) => {
    const x = format(a.limits[key]), y = format(b.limits[key])
    return <tr data-changed={x!==y}><th scope="row">{name}</th><td>{x}</td><td>{y}</td></tr>
  }
  return <table className="ev-limits" aria-label={tx('同一时刻的发电制动上限')}>
    <thead><tr>
      <th scope="col">{tx(axis === 'temp' ? '初始电池温度' : '起始电量')}</th>
      <th scope="col">{start(a)}</th><th scope="col">{start(b)}</th>
    </tr></thead>
    <tbody>
      {row('motorKW',tx('电机上限'),kw)}
      {row('charge',tx('电量系数'),factor)}
      {row('temperature',tx('温度系数'),factor)}
      {row('ceilingKW',tx('发电制动上限'),kw)}
    </tbody>
  </table>
}

/** A static vector view when the GPU cannot draw the electrode scene.
 * The orange arc is the friction share, the arrow is net charging, and
 * the fill level is the charge at that same instant. */
export function RecoveryDiagram({ value }:{ value:Recovery }) {
  const { peak } = value.selected
  const friction = peak.brakeKW ? peak.frictionKW/peak.brakeKW : 0
  const amps = incomingAmps(peak)
  return <svg viewBox="0 0 300 90" aria-hidden="true" fill="none">
    <g stroke="#92a6be" strokeWidth="3">
      <circle cx="48" cy="45" r="37"/>
      <circle cx="48" cy="45" r="9"/>
      <circle cx="48" cy="45" r="24" strokeWidth="8" stroke="#415364"/>
      <circle cx="48" cy="45" r="24" strokeWidth="8" pathLength="1" strokeDasharray={friction+' 1'}
        transform="rotate(-90 48 45)" stroke="#ff9a64"/>
      <rect x="186" y="16" width="94" height="58" rx="8"/>
      <path d="M284 35 h4 v20 h-4"/>
    </g>
    <rect x="192" y="22" width={82*peak.soc} height="46" rx="4" fill="#82e3d4" opacity=".86"/>
    {amps>0 ? <g stroke="#82e3d4" strokeWidth={2+Math.min(6,amps/36)} strokeLinecap="round" strokeLinejoin="round">
      <path d="M99 45 H166 M154 33 L166 45 154 57"/>
    </g> : <path d="M99 45 H166" stroke="#92a6be" strokeWidth="2" strokeDasharray="5 6"/>}
  </svg>
}

/** A wheel-end power balance at one instant. Pack discharge for auxiliaries
 * does not count as power taken from the wheel. */
export function BrakeReading({ value }:{ value:Recovery }) {
  const tx = useExperienceI18n(), { locale } = useI18n()
  const { peak } = value.selected
  return <>
    <dl className="ev-braking-ledger">
      <div><dt>{tx('轮端制动')}</dt><dd>{kw(peak.brakeKW)}</dd></div>
      <div><dt>{tx('存入电池')}</dt><dd>{kw(peak.regenKW)}</dd></div>
      <div><dt>{tx('盘上发热')}</dt><dd>{kw(peak.frictionKW)}</dd></div>
      <div><dt>{tx('转换损耗与辅助用电')}</dt><dd>{kw(otherWheelKW(peak))}</dd></div>
    </dl>
    <a href={driveLink('electric-car', locale, value.input, {
      near: value.selected.startSoc !== HILL.soc,
      ...(peak.brakeKW > 0 && { at: peak.time }),
    })}>
      {tx(peak.brakeKW > 0
        ? '在两辆车上看这一刻（26 °C，62% 和 98%）'
        : '用这次制动重放 26°C 的两辆车（62% 和 98%）')}
    </a>
  </>
}
