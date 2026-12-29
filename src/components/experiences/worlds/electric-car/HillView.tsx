import {
  ArrowCounterClockwise, ArrowUpRight, BatteryCharging, CaretRight, CarProfile, Cube, Disc, FlagCheckered,
  Intersect, Path, Play, Repeat, Speedometer, Timer,
} from '@phosphor-icons/react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Action, Card, Pin, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { balanceWh, driveLink, frameAt, HILL, HZ, initialWh, INPUT_HZ, type DriveFrame } from '~/lib/drive-compare'
import { brake, seekHill, swapPack, toggleHill, type Trial } from './hill'
import type { Visit } from './tour'
import { HillSketch, sketchPins } from './HillSketch'
import './styles/hill.css'

type Translate = (zh: string) => string
type Edit = (action: (s: Visit) => void) => void
const reading = (n:number) => n>1e-7 && n<.05 ? '<0.1' : n.toFixed(1)
const wh = (n: number) => reading(n) + ' Wh'
const celsius = (n: number) => n.toFixed(1) + ' °C'
// Avoid rounding a short miss into the bay.
const metres = (n: number) => (n < HILL.from && n >= HILL.from-.05 ? '<'+HILL.from :
  n > HILL.to && n < HILL.to+.05 ? '>'+HILL.to : reading(n)) + ' m'
const speed = (n: number) => (n > 0 && n < 1 ? '<1' : Math.round(n)) + ' km/h'
const percent = (n: number) => Math.round(n * 100) + '%'
const inBay = (x:number) => x >= HILL.from && x <= HILL.to
const grade = Math.abs(HILL.grade) + '%'
const zone = HILL.from + '–' + HILL.to + ' m'
const charge = (near:boolean) => percent(near ? HILL.near : HILL.soc)
const less = (v:number,tx:Translate) => v < 1e-7 ? tx('回收量相同') :
  tx('少收回 {n}').replace('{n}', v < .05 ? '<0.1 Wh' : wh(v))

function outcome(f: Pick<DriveFrame, 'result' | 'speedKmh'>, tx: Translate) {
  switch (f.result) {
    case 'parked': return tx('区内停稳')
    case 'early': return tx('停早了')
    case 'late': return tx('停过了')
    case 'past': return tx('驶过车位')
    case 'timeout': return tx('仍在移动')
    default: return speed(f.speedKmh)
  }
}

export function hillSummary(h: Trial, tx: Translate, sharing=false) {
  const f = h.frame
  if (h.source === 'ready') return tx('下坡到站') + ' · ' + zone
  const where = outcome(f, tx) + ' · ' + metres(f.metres)
  if (!h.second) return [where, charge(false), tx('已回收'), wh(f.recoveredWh)].join(' · ')
  const a = frameAt(h.first!, f.time), b = frameAt(h.second, f.time)
  if (sharing) {
    const diff = a.recoveredWh - b.recoveredWh
    const delta = less(Math.abs(diff),tx)
    return where + ' · ' + (Math.abs(diff)<1e-7 ? delta : charge(diff>0)+' '+delta)
  }
  return [where, charge(false)+' '+wh(a.recoveredWh), charge(true)+' '+wh(b.recoveredWh)].join(' · ')
}

function explanation(h: Trial, tx: Translate, calm: boolean, paused:boolean) {
  const f = h.frame
  if (h.source === 'ready') return tx(calm
    ? '拖动制动条，再看车心能否停进绿区。'
    : '拖动制动条，让车心停进绿区，能收回多少电？')
  if (h.second) {
    if (f.result === 'rolling') return tx(h.source === 'held' ? '保持最后的制动力重放。' :
      f.limited ? '电池快满了，收不进多少电，剩下的只好在刹车盘上变成热。' : '刹车一模一样，只是电池快满了。')
    const delta = h.first!.last.recoveredWh - h.second.last.recoveredWh
    if (Math.abs(delta) < 1e-7) return tx('回收相同，可倒拖看制动。')
    return tx('同样制动，{soc} 起步{delta}。')
      .replace('{soc}', charge(delta >= 0)).replace('{delta}', less(Math.abs(delta), tx))
  }
  switch (f.result) {
    case 'early': return tx('离绿区还差 {n}，试着减小制动力。').replace('{n}', metres(HILL.from - f.metres))
    case 'late': return tx('超出绿区 {n}，试着增大制动力。').replace('{n}', metres(f.metres - HILL.to))
    case 'past': return tx('终点仍有 {v}，动能还在。').replace('{v}', speed(f.speedKmh))
    case 'timeout': return tx('20 秒到了，车还没有停稳。')
    case 'parked': return tx('停在 {n}。近满电会怎样？').replace('{n}', metres(f.metres))
    default:
      if (h.source === 'demo') return tx('先滑 3 秒，再踩下去四成。看看车停在哪儿。')
      if (!h.live) return tx('倒拖看回充和摩擦。')
      if (calm) return tx('调好力度，再看结果。')
      if (paused && !f.time) return tx('选好力度，按播放或空格。')
      if (!h.request) return tx('正在滑行。右拖制动。')
      if (h.prediction == null) return tx('按当前力度，本段内停不下。')
      return tx('松手保持力度。圆圈是预计停车点。')
  }
}

/** Side profile of the full 210 m. The exaggerated car is centred on its
 * actual station; the camera can orbit without changing this reference. */
function RoadScale({ h, tx }: { h: Trial; tx: Translate }) {
  const f = h.frame
  const x = (m:number) => 100 * m / HILL.end + '%'
  const prediction = h.live && h.prediction
  const previous = h.second ? h.first?.last : h.previous
  return <div className="ec-hill-profile" data-experience-overlay="true">
    <div className="ec-hill-distance">
      <strong className={h.source==='ready' && previous ? 'ec-hill-zero':undefined}>{metres(f.metres)}</strong>
      <span>{h.source==='ready' ? speed(f.speedKmh) : f.time.toFixed(1)+' s'}</span>
      {h.source==='ready' && previous && <span className="ec-hill-previous">{tx('上一次')} {metres(previous.metres)}</span>}
      {prediction != null && <span className="ec-hill-predict">{tx('预计')} {metres(prediction)}</span>}
      <span className="ec-hill-target"><FlagCheckered aria-hidden="true"/>{zone}</span>
    </div>
    <div className="ec-hill-road" aria-hidden="true">
      <div className="ec-hill-lane">
        <i className="ec-hill-covered" style={{ width:x(f.metres) }}/>
        <i className="ec-hill-zone" style={{ left:x(HILL.from), width:x(HILL.to-HILL.from) }}><FlagCheckered/></i>
        {previous && previous.result !== 'past' && previous.result !== 'timeout' &&
          <i className="ec-hill-old" style={{ left:x(previous.metres) }}/>}
        {prediction != null && <i className="ec-hill-ghost" data-inside={inBay(prediction)}
          style={{ left:x(prediction) }}/>}
        <svg className="ec-hill-car" style={{ left:x(f.metres) }} viewBox="0 0 48 22">
          <path fill="currentColor" d="M1 16V9l8-2 8-5h12l9 6 7 2 2 6-4 1H4Z"/>
          <path fill="#173143" d="m12 8 6-4h4v4zm12 0V4h5l6 4z"/>
          <rect x="1" y="10" width="4" height="4" rx="1" fill={f.pedal?'#ff7541':'#9a443a'}/>
          <g fill="#112334" stroke="currentColor" strokeWidth="1.6">
            <circle cx="10" cy="16.5" r="4"/><circle cx="37" cy="16.5" r="4"/>
          </g>
        </svg>
      </div>
    </div>
  </div>
}

function Trace({ h, tx }: { h:Trial; tx:Translate }) {
  const duration = h.first?.last.time ?? HILL.seconds
  const x = (t:number) => Math.min(240, 240*t/duration).toFixed(2)
  const data = h.inputs.map((v,i) => 'V' + (25 - 23 * v).toFixed(1) + 'H' + x(i === h.inputs.length-1 ? duration : (i+1)/INPUT_HZ)).join('')
  return <div className="ec-hill-trace">
    <span>{tx('制动')} {percent(h.frame.pedal)}</span>
    <svg viewBox="0 0 240 27" preserveAspectRatio="none" aria-label={tx('制动力随时间变化')} role="img">
      <path d="M0 25H240" stroke="#c5d5e15c" strokeWidth="1"/>
      <path d={'M0 25'+data} fill="none" stroke="#ffb779" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
      <path d={'M'+x(h.frame.time)+' 1v25'} stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    </svg>
  </div>
}

/** Distances explain misses. Only compare yields from two valid stops. */
function previousNote(h: Trial, tx: Translate) {
  const last = h.previous
  if (!last || h.second) return
  if (h.source === 'ready') {
    return tx('上一次') + ' · ' + (last.steady == null ? outcome(last, tx) : tx('制动') + ' ' + percent(last.steady))
  }
  if (h.source !== 'hand' || h.frame.result === 'rolling') return
  if (last.result !== 'parked') return tx('上一次') + ' · ' + outcome(last, tx)
  if (h.frame.result !== 'parked') return tx('上一次') + ' · ' + metres(last.metres)
  const gap = h.frame.recoveredWh - last.recoveredWh
  if (Math.abs(gap) < 1e-7) return tx('回收量相同')
  if (Math.abs(gap) < .05) return tx('相差不到 0.1 Wh')
  return tx('比上一次') + (gap > 0 ? ' +' : ' −') + wh(Math.abs(gap))
}

function Gauge({ h, tx, open }: { h: Trial; tx:Translate; open:()=>void }) {
  const f = h.frame
  const full = initialWh + f.gravityWh
  const note = previousNote(h, tx)
  const row = (sample:DriveFrame, near:boolean) => <span className="ec-hill-row" data-active={near===h.near}>
    {h.second && <b>{charge(near)}</b>}
    <strong>{wh(sample.recoveredWh)}</strong>
    <span className="ec-hill-heat">{wh(sample.frictionWh)}</span>
    <span className="ec-hill-temp">{celsius(sample.brakeC)}</span>
    <span className="ec-hill-stack" aria-hidden="true">
      <i style={{ width:100 * sample.recoveredWh / full + '%' }}/>
      <i style={{ width:100 * sample.frictionWh / full + '%' }}/>
    </span>
  </span>
  const a = h.second ? frameAt(h.first!, f.time) : f
  return <button type="button" className="ec-hill-gauge" onClick={open} aria-label={tx('打开能量账本')}
    data-double={!!h.second} data-recovered={f.recoveredWh} data-friction={f.frictionWh} data-temperature={f.brakeC}>
    <span className="ec-hill-head">
      {h.second && <span>{tx('起始')}</span>}
      <span>{tx('已回收')}</span><span className="ec-hill-heat">{tx('摩擦热')}</span>
      <span className="ec-hill-temp">{tx('盘温')}</span>
    </span>
    {row(a,false)}
    {h.second && row(frameAt(h.second, f.time),true)}
    <span className="ec-hill-ledger-link">
      <span>{tx('能量账本')}<CaretRight aria-hidden="true"/></span>
      {note ? <span className="ec-hill-last-wh">{note}</span> : f.result==='rolling' && <span>
        <span className="ec-hill-flow">{f.limited ? tx('回收受限') : f.regenKW>.01 ? tx('后轮 → 电池') : tx('回充')} </span>
        <span className="ec-hill-short-flow">{tx('回充')} </span>{reading(f.regenKW)} kW</span>}
    </span>
  </button>
}

function markScroll(el: HTMLDivElement) {
  const end = Math.max(1,el.scrollHeight - el.clientHeight)
  el.style.setProperty('--book-at', Math.max(0, Math.min(100, 100 * el.scrollTop / end)) + '%')
}

/** Make the complete balance reachable before its two links. Native
 * scrolling keeps touch, wheel and keyboard on the same element. */
function LedgerBody({ label, children }: { label:string; children:ReactNode }) {
  const pane = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useLayoutEffect(()=>{
    const el = pane.current!
    const update = () => {
      const end = el.scrollHeight - el.clientHeight
      setScrolls(end > 1)
      markScroll(el)
      el.style.setProperty('--book-size', 100 * el.clientHeight / Math.max(1,el.scrollHeight) + '%')
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    observer.observe(el.firstElementChild!)
    return () => observer.disconnect()
  },[])
  return <div ref={pane} role="region" aria-label={label} className="ec-hill-book"
    tabIndex={scrolls ? 0 : undefined}
    onScroll={e=>markScroll(e.currentTarget)}
    onKeyDown={e=>{
      // Reserve Space for native page scrolling while the book has focus.
      if (scrolls && e.key===' ' && e.target===e.currentTarget) e.stopPropagation()
    }}>
    <div>{children}</div>
  </div>
}

function Ledger({ h, tx, close }: { h: Trial; tx: Translate; close:()=>void }) {
  const { locale } = useI18n()
  const f = h.frame, { available, road } = balanceWh(f)
  const row = (name:string, value:number) => <div key={name}><dt>{name}</dt><dd>{wh(value)}</dd></div>
  const input = h.inputs.length ? h.inputs : [0]
  const matched = h.first && h.first.peak
  return <Card title={tx('能量账本')} closeLabel={tx('关闭')} onClose={close}
    kicker={charge(h.near)+' · '+f.time.toFixed(1)+' s · '+metres(f.metres)}>
    <LedgerBody label={tx('能量账本')}>
      <p>{tx('两车各重 1,945 kg，初速 72 km/h，下坡还会释放势能。')}</p>
      <dl className="ec-hill-ledger">
        {row(tx('初始动能'),initialWh)}
        {row(tx('释放的势能'),f.gravityWh)}
        {row(tx('电池另支出'),f.consumedWh)}
        {row(tx('合计输入'),available + f.consumedWh)}
        {row(tx('仍在运动'),f.kineticWh)}
        {row(tx('存入电池'),f.recoveredWh)}
        {row(tx('摩擦生热'),f.frictionWh)}
        {row(tx('风阻与滚阻'),road)}
        {row(tx('机电与电池损耗'),f.conversionWh)}
        {row(tx('车载用电'),f.auxWh)}
      </dl>
      <p>{tx(matched?.brakeKW===0
        ? '全程滑行，两车都没有回收。'
        : f.limited || h.near && h.second?.peak.limited
        ? '近满电时电池限制回充。制动盘补足制动力，停车点不变。'
        : '车轮带动电机发电，经逆变器回充。低速时主要靠制动盘。')}</p>
      <p className="ec-hill-rounding">{tx('读数取一位小数，差值按原数算。')}</p>
      {matched && <div className="ec-hill-related">
        <a href={driveLink('ev-battery',locale,input,{soc:h.near ? HILL.near:HILL.soc})}>
          {tx('查看电池限流')} <ArrowUpRight aria-hidden="true"/>
        </a>
        <a href={driveLink('car-teardown',locale,input,{at:f.time,near:h.near,done:true})}>
          {tx('换燃油车看传动')} <ArrowUpRight aria-hidden="true"/>
        </a>
      </div>}
    </LedgerBody>
  </Card>
}

type SelectedPoint = 'wheel' | 'pack'
/** A pair of component probes, only after the counterfactual exists. The
 * wheel follows the cursor. The pack compares the first maximum of required
 * wheel power, so even at rest its two currents refer to one stated event. */
function HillPart({ h, part, close, inspect, detail, simple, tx }: {
  h:Trial; part:SelectedPoint; close:()=>void; inspect:()=>void; detail:boolean; simple:boolean; tx:Translate
}) {
  const { locale } = useI18n()
  const wheel = part === 'wheel'
  const peak = h.first!.peak
  const time = wheel ? h.frame.time : peak.time
  const a = frameAt(h.first!,time), b = frameAt(h.second!,time)
  const focus = wheel ? charge(h.near)+' · '+time.toFixed(2)+' s · '+metres(a.metres) :
    !peak.brakeKW ? tx('下坡') : tx('制动峰值')+' · '+time.toFixed(2)+' s · '+reading(peak.brakeKW)+' kW'
  const row = (sample:DriveFrame,near:boolean) => <tr data-selected={near===h.near}>
    <th scope="row">{charge(near)}</th>
    <td>{wheel ? wh(sample.frictionWh) : reading(sample.regenKW)+' kW'}</td>
    <td>{wheel ? celsius(sample.brakeC) : reading(Math.max(0,-sample.currentA))+' A'}</td>
  </tr>
  const extra = b.frictionWh - a.frictionWh
  const note = wheel
    ? extra >= .05
      ? tx('同样制动，近满电时盘上多生热 {n}。').replace('{n}', wh(extra))
      : tx('红色卡钳不随车轮转。刹车片夹住旋转的盘，把一部分动能变成热。')
    : !peak.brakeKW ? tx('全程滑行，两车都没有回收。')
    : b.limited ? tx('电池快满了，收不进多少电，剩下的只好在刹车盘上变成热。')
    : tx('车轮带动电机发电，经逆变器回充。低速时主要靠制动盘。')
  return <Card title={tx(wheel ? '车轮与制动盘' : '动力电池')} closeLabel={tx('关闭')} onClose={close} kicker={focus}>
    <table className="ec-hill-samples" data-part={part}>
      <thead><tr><th scope="col">{tx('起始')}</th><th scope="col">{tx(wheel?'摩擦热':'回充')}</th>
        <th scope="col">{tx(wheel?'盘温':'回充电流')}</th></tr></thead>
      <tbody>{row(a,false)}{row(b,true)}</tbody>
    </table>
    <p>{note}</p>
    <div className="ec-hill-related">
      {wheel && !simple ? <Action outline icon={Disc} onClick={inspect}>{tx(detail?'看整车制动':'近看制动盘')}</Action>
        : <>
          {peak.brakeKW>0 && <Action outline icon={Timer} onClick={inspect}>
            {wheel ? tx('制动峰值')+' · '+peak.time.toFixed(2)+' s' : tx('跳到这一刻')}
          </Action>}
          {!wheel && <a href={driveLink('ev-battery',locale,h.inputs,{soc:h.near ? HILL.near:HILL.soc})}>
            {tx('电池限流')} <ArrowUpRight aria-hidden="true"/>
          </a>}
        </>}
    </div>
  </Card>
}

export function HillView({ s, edit, calm, restart, compare, ledger, onLedger, simple, restoreScene, point, selectPoint, partInfo }: {
  s: Visit; edit: Edit; calm: boolean; restart:()=>void; compare:()=>void
  ledger:boolean; onLedger:(shown:boolean)=>void; simple:boolean; restoreScene:()=>void
  point:SelectedPoint|null; selectPoint:(value:SelectedPoint|null)=>void; partInfo:ReactNode
}) {
  const tx = useExperienceI18n()
  const h = s.hill!, f = h.frame, ready = h.source === 'ready'
  const complete = f.result !== 'rolling', replay = h.first
  // Range inputs round down when the maximum isn't a multiple of the step.
  // Index actual samples, including a possible fractional last road crossing.
  // The visible and accessible value stays in seconds.
  const end = replay ? replay.frames.length - 1 : 0
  const root = useRef<HTMLDivElement>(null)
  const keyboard = useRef(false)
  const play = () => edit(v => toggleHill(v, calm))
  const resetView = (v: Visit) => { v.view = {manual:false, yaw:0, pitch:0, zoom:1} }
  const plate = () => edit(v=>{ v.detail=!v.detail; if(v.detail)v.skin=1; resetView(v) })
  const body = () => edit(v=>{ v.skin=(v.skin+1)%3; v.detail=false; resetView(v) })
  const playLabel = tx(calm ? complete ? '回到起点' : '查看停车结果' :
    ready ? '滑行出发' : s.paused ? complete ? '重放制动' : '继续' : '暂停')
  const source = tx(ready ? '教学模型' : h.source==='demo' ? '示范' : h.source==='link' ? '分享重放' :
    h.source==='held' ? '保持末次力度' : h.second ? '同一制动' : '亲手制动')
  const kicker = <><span className="ec-hill-battery" aria-hidden="true">
    <i style={{width:charge(h.near)}}/></span><span>{charge(h.near)}{simple ? ' · '+tx('简化画面') : <span className="ec-hill-grade"> · {grade} {tx('下坡')}</span>} · {source}</span></>
  let action: ReactNode
  if (ready && calm) action = <Action outline icon={Play} onClick={play}>{tx('查看停车结果')}</Action>
  else if (h.second) action = <Action outline icon={Repeat} onClick={()=>edit(swapPack)}>
    {tx(h.near ? '切回 62%' : '切换到 98%')}</Action>
  else if (complete && f.result==='parked') action = <Action outline icon={BatteryCharging} onClick={compare}>{tx('换 98% 重跑')}</Action>
  else if (complete) action = <Action outline icon={ArrowCounterClockwise} onClick={restart}>{tx('从坡顶再来')}</Action>
  else if (calm && h.live) action = <Action outline icon={FlagCheckered} onClick={play}>{tx('查看停车结果')}</Action>
  const infoOpen = !!partInfo
  useLayoutEffect(()=>{
    if (!ledger && !point && !infoOpen) return
    const panel = root.current!
    const previous = document.activeElement
    panel.querySelector<HTMLButtonElement>('.wk-card-head button')?.focus({preventScroll:true})
    return () => {
      const origin = previous instanceof HTMLElement && previous.isConnected && previous!==document.body
        ? previous : panel.querySelector<HTMLInputElement>('.wk-transport input')
      origin?.focus({preventScroll:true})
    }
  },[ledger,point,infoOpen])

  return <div className="ec-hill" ref={root} data-source={h.source} data-result={f.result}
    data-pair={!!h.second} data-position={f.metres} data-time={f.time} data-near={h.near}
    data-playing={!s.paused} data-ledger={ledger || undefined} data-simple={simple || undefined}>
    {simple && <div className="ec-hill-sketch">
      <HillSketch f={f}/>
      {h.second && s.paused && (['pack','wheel'] as const).map(part =>
        <div key={part} data-point={part} style={sketchPins[part]} data-selected={point===part||undefined}>
          <Pin label={tx(part==='pack'?'动力电池':'车轮与制动盘')} onClick={()=>selectPoint(part)}/>
        </div>)}
    </div>}
    <WorldTitle key={h.second?'compare':'descent'} kicker={kicker} opening={ready} className="ec-hill-title"
      title={ready?tx('下坡到站'):outcome(f,tx)} text={explanation(h,tx,calm,s.paused).replace(/(\d) (?=Wh|km\/h|m\b)/g,'$1\u00a0')}
      more={<Gauge h={h} tx={tx} open={()=>onLedger(true)}/>}>{action}</WorldTitle>
    {h.second && !ledger && <div className="ec-hill-compare-links" data-experience-overlay="true">
      <CompareLinks h={h} />
    </div>}
    <div className="ec-hill-controls" data-experience-overlay="true"
      onPointerDownCapture={()=>{ keyboard.current=false }}
      onKeyDownCapture={e=>{
        if (!(e.target instanceof HTMLInputElement) || e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
        keyboard.current=true
        if (e.key===' ' || e.key==='Enter') {
          e.preventDefault()
          if (!e.repeat) play()
        }
      }}>
      <RoadScale h={h} tx={tx}/>
      {replay && <Trace h={h} tx={tx}/>}
      {replay ?
        <Transport key="review" label={tx('重放时间')} min={0} max={end} step={1} value={complete ? end : Math.round(f.time * HZ)}
          onChange={index=>edit(v=>seekHill(v,index / HZ))} start={tx('重放')} readout={f.time.toFixed(2)+' s'}
          playing={!s.paused} onPlay={play} playLabel={playLabel}/> :
        <Transport key="brake" label={tx('制动力度')} min={0} max={100} step={2} value={Math.round(h.request*100)}
          onChange={value=>edit(v=>brake(v,value/100,calm || keyboard.current))} start={tx('制动')} readout={percent(h.request)}
          playing={!s.paused} onPlay={calm ? undefined:play} playLabel={playLabel}/>}
    </div>
    <Tools>
      {!calm && <Tool icon={h.slow?Speedometer:Timer} label={tx(h.slow?'恢复原速':'半速慢放')} pressed={h.slow}
        onClick={()=>edit(v=>{ v.hill!.slow=!v.hill!.slow })}/>}
      {simple && <Tool icon={Cube} label={tx('恢复三维')} onClick={restoreScene}/>}
      {!simple && <Tool icon={s.skin?CarProfile:Intersect} label={tx(s.skin===2?'装上车身':s.skin===1?'移走车身':'剖开车身')}
        pressed={s.skin!==0} onClick={body}/>}
      {!simple && <Tool icon={Disc} label={tx(s.detail?'看整车制动':'近看制动盘')} pressed={s.detail} onClick={plate}/>}
      <Tool icon={ArrowCounterClockwise} label={tx('从坡顶再来')} onClick={restart}/>
    </Tools>
    {((h.slow && !calm) || s.detail && !simple) && <p className="ec-hill-note" data-experience-overlay="true">
      {h.slow && !calm && '0.5×  '}{s.detail && !simple && <><b>{celsius(f.brakeC)}</b>{' '}<span>{tx('制动盘伪彩色 · 23–73 °C')}</span></>}</p>}
    <span className="ec-hill-sr" aria-live="polite" aria-atomic="true">{complete ? hillSummary(h,tx) : ''}</span>
    {partInfo}
    {point && <HillPart h={h} tx={tx} part={point} close={()=>selectPoint(null)} detail={s.detail} simple={simple}
      inspect={point==='wheel' && !simple ? plate : ()=>edit(v=>seekHill(v,h.first!.peak.time))}/>}
    {ledger && <Ledger h={h} tx={tx} close={()=>onLedger(false)}/>}
  </div>
}

function CompareLinks({ h }: { h: Trial }) {
  const { locale } = useI18n(), tx = useExperienceI18n()
  return <>
    <a href={driveLink('ev-battery',locale,h.inputs,{soc:h.near ? HILL.near:HILL.soc})}>
      <BatteryCharging aria-hidden="true"/>{tx('电池限流')}<ArrowUpRight aria-hidden="true"/>
    </a>
    <a href={driveLink('car-teardown',locale,h.inputs,{at:h.frame.time,near:h.near,done:true})}>
      <Path aria-hidden="true"/>{tx('燃油车对照')}<ArrowUpRight aria-hidden="true"/>
    </a>
  </>
}
