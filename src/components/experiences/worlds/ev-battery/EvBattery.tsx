import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowClockwise, BatteryCharging, CarProfile, Eye, Fire, MagnifyingGlassPlus, Path, Plug, Question, Seat, Thermometer } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Slider, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { experiment, focus, restore, scrub, setup, share, STEPS, still, type Live, type ModeId, type StepId } from './lab'
import { placeLabels } from './labels'
import { atDistance, charging, COLD, CRUISE_KW, CUT_OFF, FULL_KW, heating, NIGHT, parked, powerAt, push, THIEVES, trip, WARM } from './model'
import { TINTS } from './miles'
import { BrakeReading, LimitReading, RecoveryDiagram, recoverySummary, RecoveryView } from './RecoveryView'
import { Sound } from './sound'
import { Theatre, type MarkSet } from './theatre'
import { chargePages, chargeWords, heatPages, helpNames, insidePages, insideWords, milesPages, nightPages, recoveryPages, thiefNames, thiefPages, type Page } from './words'
import './styles/ev-battery.css'

const HELPS = [['plug',Plug],['seats',Seat],['pump',Fire]] as const
const PAGES = { night:nightPages, miles:milesPages, heat:heatPages, inside:insidePages, charge:chargePages }
type Fact = [name:string, value:string|number, unit?:string]
type Sheet = { pages:Page[]; at:number; route?:boolean }
const degree = (t:number) => Math.round(t*10)/10 + '°C'
const clock = (hours:number, offset=0) => {
  const minutes = Math.round(hours*60)
  return [Math.floor(minutes/60+offset)%24,minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
}
const limited = (v:number) => Math.max(0,Math.min(1,v))

export function EvBattery({ controls }:{ controls:ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const live = useRef<Live>(null!)
  if (!live.current) live.current = restore(incoming,worldPrefersReducedMotion())
  const [ui,show] = useState<Live>(()=>({ ...live.current }))
  const [sheet,setSheet] = useState<Sheet|null>(null)
  const opener = useRef<HTMLElement|null>(null)
  const [names,setNames] = useState<MarkSet>('')
  const [broken,setBroken] = useState(false)
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const scope = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLDivElement>(null)
  const theatre = useRef<Theatre|null>(null), sound = useRef<Sound|null>(null)
  const { muted } = useSiteBgm(), quiet = useRef(muted), calm = useWorldReducedMotion()
  const unlocked = useRef(false)
  const present = focus(ui), opening = present === 'clock' && ui.hours === 0 && !ui.tried && !ui.playing
  const tried = useRef<StepId>(present)
  const press = useRef<{ since:number; latched:boolean }|null>(null)
  const change = useCallback((patch:Partial<Live>,didTry=true)=>{
    const l = live.current
    Object.assign(l,patch)
    l.tried = didTry
    tried.current = focus(l)
    show({ ...l })
  },[])
  const enter = (id:StepId) => {
    press.current = null
    opener.current = null
    setSheet(null)
    change(setup(id,live.current),false)
  }
  const perform = () => {
    opener.current = null
    setSheet(null)
    change(experiment(live.current))
  }

  useShareableState({ state:share(ui), summary:summary() })
  useShareCapture(useCallback(()=>theatre.current?.snapshot() ?? null,[]))

  // The site speaker is the sole switch. An old signal must not survive backgrounding or unmount.
  useEffect(()=>{
    quiet.current = muted
    if (muted || host.current?.closest('[data-panel-open=true]')) sound.current?.setOn(false)
    else if (unlocked.current) sound.current?.start()
  },[muted])
  useEffect(()=>{
    if (broken) return
    const player = sound.current = new Sound()
    // Gesture ownership stays with this visit. A previous world may have
    // activated the browser already, but it cannot start this sound graph.
    const covered = () => host.current?.closest('[data-panel-open=true]')
    const wake = (event:Event) => {
      if (!event.isTrusted) return
      unlocked.current = true
      if (!quiet.current && !covered()) { player.start(); theatre.current?.invalidate() }
    }
    const visibility = () => {
      if (document.hidden) {
        player.setOn(false)
        if (press.current) {
          press.current = null
          live.current.pedal = false
          show({ ...live.current })
        }
      }
      else if (unlocked.current && !quiet.current && !covered()) player.start()
    }
    visibility()
    window.addEventListener('pointerdown',wake)
    window.addEventListener('pointerup',wake)
    window.addEventListener('keydown',wake)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      window.removeEventListener('pointerdown',wake)
      window.removeEventListener('pointerup',wake)
      window.removeEventListener('keydown',wake)
      document.removeEventListener('visibilitychange',visibility)
      player.dispose()
      sound.current = null
    }
  },[broken])
  useEffect(()=>{
    const l = live.current
    l.still = calm || broken
    if (l.still) l.playing = false
    if (broken && l.mode === 'charge' && l.warmed && !l.chargeHeld) l.chargingTemp = 35
    show({ ...l })
  },[calm,broken])

  useEffect(()=>{
    const l = live.current, target = canvas.current!
    if (broken) {
      const resume = () => setBroken(false)
      target.addEventListener('webglcontextrestored',resume)
      return ()=>target.removeEventListener('webglcontextrestored',resume)
    }
    const failed = (event?:Event) => {
      event?.preventDefault()
      delete target.dataset.ready
      sound.current?.setOn(false)
      setNames('')
      setBroken(true)
    }
    let t: Theatre
    try { t = new Theatre(target,host.current!,l) }
    catch { failed(); return }
    theatre.current = t
    target.addEventListener('webglcontextlost',failed)
    let elapsed = 0, set:MarkSet = '', wasMeter = false
    const trace:number[] = []
    t.onPanel = open=>{
      if (open) sound.current?.setOn(false)
      else if (unlocked.current && !quiet.current) sound.current?.start()
    }
    t.onTick = dt=>scrub(l,dt)
    t.onHand = ()=>show({ ...l })
    t.onFrame = dt=>{
      const step = focus(l), m = t.particles
      sound.current?.update(l,step,dt,m?.amps ?? 0,t.now.held,m?.arrived ?? 0,m?.blocked ?? 0)
      if (m) { m.arrived = 0; m.blocked = 0 }
      if (scope.current && step === 'pedal') {
        if (!wasMeter || l.still) trace.length = 0
        trace.push(t.now.volts)
        if (trace.length > 260) trace.shift()
        draw(scope.current,trace)
        wasMeter = true
      } else wasMeter = false
      elapsed += dt
      if (elapsed < .085 && (!l.still || l.playing)) return
      elapsed = 0
      if (step !== tried.current) {
        tried.current = step
        l.tried = false
      }
      show(old=>old.hours === l.hours && old.road === l.road && old.deep === l.deep && old.playing === l.playing &&
        old.chargingTemp === l.chargingTemp && old.metal === l.metal ? old : { ...l })
    }
    t.onPlace = (next,spots)=>{
      if (next !== set) { set = next; setNames(next) }
      if (marks.current && marks.current.dataset.set === next) placeLabels(marks.current,spots)
    }
    return ()=>{
      target.removeEventListener('webglcontextlost',failed)
      t.dispose()
      theatre.current = null
    }
  },[broken])
  useEffect(()=>{
    if (!theatre.current) return
    theatre.current.opening = opening
    theatre.current.carded = !!sheet
    theatre.current.layout()
  },[opening,sheet,ui,names,tx,muted,broken])

  useEffect(()=>{
    const root = host.current?.parentElement
    if (!sheet) {
      const source = opener.current
      opener.current = null
      if (source && root) {
        // A projected label can disappear when the camera moves in the card.
        const target = source.isConnected && source.getClientRects().length
          ? source : root.querySelector<HTMLElement>('.wk-tools button')
        target?.focus({ preventScroll:true })
      }
      return
    }
    const card = root?.querySelector('.wk-card')
    const body = card?.querySelector<HTMLElement>('.wk-card-body')
    if (body) {
      body.scrollTop = 0
      body.tabIndex = body.scrollHeight>body.clientHeight ? 0 : -1
    }
    if (opener.current && !card?.contains(document.activeElement)) {
      card?.querySelector<HTMLElement>('.wk-card-head button')?.focus({ preventScroll:true })
    }
    const close = (event:KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const page = host.current?.closest('.experience-page')
      if (page?.matches('[data-panel-open=true], [data-overlays-hidden=true]') || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setSheet(null)
    }
    document.addEventListener('keydown',close)
    return ()=>document.removeEventListener('keydown',close)
  },[sheet])

  function summary() {
    const l = ui, label = STEPS.find(([id])=>id===present)![2]
    const step = tx(label)
    if (l.mode === 'night') return [
      clock(l.hours,19), tx('室外')+' '+degree(l.temp),
      tx('电池')+' '+degree(parked(l.temp,l.hours).pack),
    ].join(' · ')
    if (l.mode === 'miles') {
      const route = trip(l.temp,l.way,l.help,l.hours)
      const progress = atDistance(route,l.road)
      return [
        degree(l.temp), tx(l.way==='city'?'市区':'高速'),
        Math.round(progress.km)+' / '+Math.round(route.left)+' km',
        progress.spent.toFixed(1)+' kWh',
      ].join(' · ')
    }
    if (l.mode === 'heat') {
      const h = heating(l.temp,l.help)
      return [step,degree(l.temp),(h.input+h.seats).toFixed(2)+' kW'].join(' · ')
    }
    if (l.mode === 'charge') {
      if (l.recovery) return recoverySummary(l.recovery,tx)
      const request = powerAt(l.power)
      return [step,degree(l.chargingTemp),charging(request,l.chargingTemp,l.limit).actual.toFixed(1)+' kW'].join(' · ')
    }
    if (present !== 'pedal') return tx(insideWords(l).title)
    const result = push(l.pedal ? FULL_KW : CRUISE_KW,l.temp)
    return [tx('电芯'),degree(l.temp),result.volts.toFixed(2)+' V',Math.round(result.kilowatts)+' kW'].join(' · ')
  }

  const fill = (s:string,n:string|number) => tx(s).replace('{n}',String(n))
  const km = tx('公里'), kw = tx('千瓦'), kwh = tx('千瓦时')
  const duration = clock(ui.hours,19)
  const cold = parked(ui.temp,ui.hours)
  const computed = (help=ui.help)=>trip(ui.temp,ui.way,help,ui.hours)
  const openSheet = (value:Sheet) => {
    const trigger = document.activeElement
    opener.current = trigger instanceof HTMLElement && trigger.matches(':focus-visible') &&
      host.current?.parentElement?.contains(trigger) ? trigger : null
    setSheet(value)
  }
  const inspect = (at:number) => openSheet({ pages:ui.recovery ? recoveryPages : PAGES[ui.mode],at })
  const info = () => inspect(0)
  const temperature = (name:string) => (
    <div className="ev-temperature">
      <span aria-hidden="true">{name}</span>
      <Slider label={name} min={COLD} max={WARM} step={1} value={ui.temp} readout={degree(ui.temp)} onChange={temp=>change({ temp })}/>
      <output>{degree(ui.temp)}</output>
    </div>
  )
  const steps:Step<ModeId>[] = STEPS.map(([id,chapter,title])=>({
    id,chapter,title:tx(title),enter:()=>enter(id),
    show:id === 'warm' ? undefined : perform,
    seconds:id === 'drive' ? 8 : 7,
  }))

  const seek = (n:number) => {
    if (ui.mode === 'night') change({ hours:n,playing:false })
    if (ui.mode === 'miles') change({ road:n,playing:false })
    if (ui.mode === 'inside') {
      const next = focus({ ...ui,deep:n })
      change({ deep:n,playing:false,pedal:false }, next !== 'pedal')
    }
  }
  const play = () => {
    const playing = !ui.playing
    if (ui.mode === 'night') change({ hours:ui.hours >= NIGHT ? 0 : ui.hours,playing })
    if (ui.mode === 'miles') change({ road:ui.road >= 1 ? 0 : ui.road,playing })
    if (ui.mode === 'inside') change({ deep:ui.deep >= 1 ? 0 : ui.deep,playing,pedal:false })
  }
  const playback = { playing:ui.playing,onPlay:broken ? undefined : play,playLabel:tx(ui.playing?'暂停':'播放'),onChange:seek }
  const down = () => {
    if (press.current) return
    press.current = { since:performance.now(), latched:live.current.pedal }
    change({ pedal:true,playing:false })
  }
  const up = (cancelled=false) => {
    const p = press.current
    if (!p) return
    press.current = null
    if (focus(live.current) !== 'pedal') return
    change({ pedal:!cancelled && !p.latched && performance.now()-p.since<240 })
  }

  return (
    <WorldStage id="ev-battery" label={tx('冬天，电动车为什么跑不远？')} controls={controls}>
      <div className="ev-stage" ref={host} data-mode={ui.mode} data-focus={present}>
        <canvas ref={canvas} aria-hidden="true" hidden={broken}/>
        {broken && <div className="ev-broken" role="status">
          {ui.recovery && <RecoveryDiagram value={ui.recovery}/>}
          {tx('三维不可用，仍可调节参数查看读数。')}
        </div>}
      </div>
      {names && <div className="ev-marks" ref={marks} data-set={names} data-experience-overlay="true">{annotations()}</div>}
      {ui.mode === 'night' && nightView()}
      {ui.mode === 'miles' && roadView()}
      {ui.mode === 'heat' && heatView()}
      {ui.mode === 'inside' && cellView()}
      {ui.mode === 'charge' && (ui.recovery
        ? <RecoveryView value={ui.recovery} onChange={recovery=>change({ recovery })} swap={perform}/>
        : chargeView())}
      {sheet && sheetView(sheet)}
      <StepBar world="ev-battery" label={tx('选择体验')} steps={steps} now={present} shown={ui.tried} chapters={[
        {id:'night',label:tx('雪夜'),icon:CarProfile},
        {id:'miles',label:tx('续航'),icon:Path},
        {id:'heat',label:tx('供暖'),icon:Fire},
        {id:'inside',label:tx('电芯'),icon:MagnifyingGlassPlus},
        {id:'charge',label:tx('充电'),icon:BatteryCharging},
      ]}/>
      {!broken && <Hint>{tx('拖动转一转 · 滚轮放大')}</Hint>}
      {!sheet && <Tools>
        <Tool icon={Question} label={tx('模型与实测')} onClick={info}/>
        {!broken && <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={()=>change({ hand:still() },ui.tried)}/>}
      </Tools>}
    </WorldStage>
  )

  function nightView() {
    const range = Math.round(trip(ui.temp,'fast',undefined,ui.hours).left)
    const title = opening ? tx('冬天，电动车为什么跑不远？').replace('为什么','\u200b为什么')
      : ui.scan ? tx('车厢和电池，谁先冷？')
      : ui.hours >= NIGHT ? tx('早上七点，准备出发') : tx('车停下后，温度还在变')
    const text = opening ? tx('把时间拖到清晨，看看电池还剩多少余温。')
      : ui.scan ? tx('蓝色更冷，橙色更暖。拖动时间，比较两条降温曲线。')
      : tx('关掉暖气，电池比车厢降温慢。续航按此刻出发估算。')
    return <>
      <WorldTitle opening={opening} title={title} text={text}
        kicker={opening ? tx('雪夜停车实验') : duration + ' · ' + fill('停车 {n} 小时',Math.round(ui.hours*10)/10)}
        more={<>
          <Facts items={[[tx('车厢'),degree(cold.cabin)],[tx('电池'),degree(cold.pack)],[tx('高速续航'),range,km]]}/>
          {ui.scan && <Cooling hours={ui.hours} temp={ui.temp} label={tx('车厢和电池降温曲线')}/>}
          {temperature(tx('室外'))}
        </>}>
        <Action outline icon={Eye} onClick={()=>change({ scan:!ui.scan },false)}>
          {tx(ui.scan ? '看车身' : '看温度剖面')}
        </Action>
      </WorldTitle>
      <Transport {...playback} label={tx('停车时间')} value={ui.hours} min={0} max={NIGHT} step={.05} start={tx('停车')} end={tx('清晨')}
        readout={duration} note={tx('模拟停车 12 小时，忽略待机耗电')}/>
    </>
  }

  function roadView() {
    const answer = computed(), meter = atDistance(answer,ui.road)
    const loss = Math.max(0,Math.round(answer.full)-Math.round(answer.left))
    const direction = ui.way === 'city' ? tx('市区') : tx('高速')
    const title = fill('满电能开 {n} 公里',Math.round(answer.left))
    const hundred = Math.abs(meter.km-100) < .1
    const text = hundred && ui.way === 'city' && !ui.help.plug
      ? fill('同跑 100 公里，市区多花 2 小时 20 分。供暖用电 {n} 千瓦时。',meter.cabinHeat.toFixed(1))
      : loss < 1 ? tx('气温温和。试着把室外温度调低。')
      : ui.help.plug ? fill('预热用了 {n} 千瓦时外接电，单独计量。',answer.grid.toFixed(1))
      : fill('比 25°C 少 {n} 公里。点虚线上的标签查看原因。',loss)
    const switchWay = (way:Live['way'])=>change({ way,playing:false,road:1 },false)
    return <>
      <WorldTitle title={title} text={text} kicker={direction+' · '+(ui.way==='city'?'30':'100')+' km/h'}
        more={<>
          <Facts items={[[tx('已行驶'),Math.round(meter.km),km],[tx('已耗电'),meter.spent.toFixed(1),kwh],[tx('用时'),clock(meter.hours)]]}/>
          <div className="ev-row" role="group" aria-label={tx('在哪儿开')}>
            <button type="button" data-action="fast" aria-pressed={ui.way==='fast'} onClick={()=>switchWay('fast')}>{tx('高速')}</button>
            <button type="button" data-action="city" aria-pressed={ui.way==='city'} onClick={()=>switchWay('city')}>{tx('市区')}</button>
            <button type="button" data-action="loss" onClick={()=>breakdown(0)}>{tx('里程分解')}</button>
          </div>
          <div className="ev-row" role="group" aria-label={tx('改善续航')}>
            {HELPS.map(([key,Icon])=>{
              const active = ui.help[key]
              const other = { ...ui.help,[key]:!active }
              const gain = Math.round((active ? 1 : -1)*(answer.left-computed(other).left))
              return <button type="button" key={key} data-action={key} aria-pressed={active}
                onClick={()=>change({ help:other,playing:false })}>
                <Icon aria-hidden="true"/>{tx(helpNames[key])}
                {gain>0 && <small>{'+'+gain}</small>}
              </button>
            })}
          </div>
          {temperature(tx('室外'))}
        </>}/>
      <Transport {...playback} label={tx('行驶距离')} value={ui.road} start={tx('出发')} end={tx('终点')}
        readout={Math.round(meter.km)+' '+km}
        note={fill('全程每百公里用电约 {n} 千瓦时',answer.per100.toFixed(1))}/>
    </>
  }

  function heatView() {
    const h = heating(ui.temp,ui.help)
    const { pump,seats } = ui.help
    const title = !h.heat ? tx('现在无需供暖') : seats ? tx('先暖座椅，再少开暖风') : pump ? tx('热泵从空气里取热') : tx('电阻丝把电变成热')
    const caption = !h.heat ? tx('把室外温度调低，观察供暖回路。')
      : seats ? tx('车厢目标降到 16°C，座椅另用 120 瓦。')
      : pump ? tx('蓝线吸热，橙线放热。气温越低，热泵通常越难省电。')
      : tx('保持车厢 21°C。切换热泵，比较用电功率。')
    const route = computed()
    const total = h.input + h.seats
    const set = (pump:boolean,seats:boolean)=>change({ help:{...ui.help,pump,seats} },false)
    return <>
      <WorldTitle title={title} text={caption} kicker={fill('车厢目标 {n}°C',h.target)}
        more={<>
          <Facts items={[[tx('用电'),total.toFixed(2),kw],[tx('从室外取热'),h.air.toFixed(2),kw],[tx('供热'),(h.heat+h.seats).toFixed(2),kw]]}/>
          <div className="ev-budget" aria-hidden="true">
            <i style={{ width:limited(total/4.2)*100+'%' }}/>
            <i style={{ width:limited(h.air/4.2)*100+'%' }}/>
          </div>
          <div className="ev-row" role="group" aria-label={tx('供暖方式')}>
            <button type="button" data-action="resistive" aria-pressed={!pump} onClick={()=>set(false,seats)}>{tx('电阻')}</button>
            <button type="button" data-action="pump" aria-pressed={pump} onClick={()=>set(true,seats)}>{tx('热泵')}</button>
            <button type="button" data-action="seats" aria-pressed={seats} onClick={()=>set(pump,!seats)}><Seat aria-hidden="true"/>{tx('座椅')}</button>
          </div>
          <div className="ev-range">{tx(ui.way==='city'?'市区续航':'高速续航')} <b>{Math.round(route.left)}</b> {km}</div>
        </>}/>
      <Transport label={tx('室外温度')} min={COLD} max={WARM} value={ui.temp} step={1} onChange={temp=>change({ temp })}
        start={tx('冷')} end={tx('暖')} readout={degree(ui.temp)}
        note={tx('显示维持车温的功率，续航另计冷启动')}/>
    </>
  }

  function cellView() {
    const word = insideWords(ui), end = present === 'pedal'
    const result = push(ui.pedal ? FULL_KW : CRUISE_KW,ui.temp)
    const button = present === 'cell' ? (ui.deep < .47 ? tx('切开外壳') : tx('合上外壳')) :
      present === 'pack' ? (ui.deep < .15 ? tx('掀开车身') : tx('装回车身')) :
      present === 'foil' ? tx('放大隔膜') : tx('从车外再钻一次')
    const jump = present === 'cell' ? (ui.deep < .47 ? .575 : .401) : present === 'pack' ? (ui.deep < .15 ? .217 : 0) :
      present === 'foil' ? .855 : 0
    const sizes = present === 'pack' ? '76 kWh' : present === 'cell' ? '21700' : present === 'foil' ? '201 μm' : tx('单节电量 60%')
    return <>
      <WorldTitle title={tx(word.title)} text={tx(word.text)} kicker={sizes}
        more={end ? <>
          <Facts items={[[tx('单节电压'),result.volts.toFixed(2),'V'],[tx('输出'),Math.round(result.kilowatts),kw]]}/>
          {!broken && <div className="ev-scope">
            <canvas ref={scope} aria-hidden="true"/>
            <small>{tx('下限 2.5 V')}</small>
          </div>}
          {temperature(tx('电芯'))}
        </> : undefined}>
        {end && <button type="button" className="ev-pedal" data-action="pedal" aria-pressed={ui.pedal}
          onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); down() }}
          onPointerUp={()=>up()} onPointerCancel={()=>up(true)} onLostPointerCapture={()=>up(true)}
          onKeyDown={e=>{ if ((e.key===' ' || e.key==='Enter') && !e.repeat) { e.preventDefault(); down() } }}
          onKeyUp={e=>{ if (e.key===' ' || e.key==='Enter') { e.preventDefault(); up() } }}
          onClick={e=>{ if (e.detail===0) change({ pedal:!ui.pedal,playing:false }) }}
          onBlur={()=>up(true)} onContextMenu={e=>e.preventDefault()}>
          {tx(ui.pedal?'松开踏板':'踩下踏板')}
        </button>}
        {!end && <Action outline icon={MagnifyingGlassPlus} onClick={()=>seek(jump)}>{button}</Action>}
      </WorldTitle>
      <Transport {...playback} label={tx('电池剖面')} value={ui.deep} start={tx('整车')} end={tx('离子')}
        note={broken ? undefined : end ? tx('按住加速，轻点可保持。粒子大小和间距为示意。') : tx('自由拖动，或播放完整剖切过程')}/>
    </>
  }

  function chargeView() {
    const request = powerAt(ui.power), c = charging(request,ui.chargingTemp,ui.limit)
    const w = chargeWords(ui), long = c.hours*60>=90
    const displayTime = long ? c.hours.toFixed(1) : Math.round(c.hours*60)
    const resume = ui.chargeHeld && ui.warmed && ui.chargingTemp < 34.9
    const compare = (limit:boolean,warmed:boolean)=>change({
      limit,warmed,metal:0,chargeHeld:false,
      chargingTemp:warmed && ui.still ? 35 : warmed && resume ? ui.chargingTemp : -10,
    },false)
    return <>
      <WorldTitle title={tx(w.title)} text={tx(w.text)} kicker={tx(ui.limit?'车载限流模型':'独立电芯模拟')}
        more={<>
          <Facts items={[
            [tx('电芯'),degree(ui.chargingTemp)],
            [tx('接收功率'),Math.round(c.actual*10)/10,kw],
            [tx('10% 到 80%'),displayTime,tx(long?'小时':'分钟')],
          ]}/>
          <div className="ev-budget" data-capped={c.capped} aria-hidden="true">
            <i style={{ width:c.actual/160*100+'%' }}/>
            <i style={{ width:(request-c.actual)/160*100+'%' }}/>
          </div>
          <div className="ev-row" role="group" aria-label={tx('充电对照')}>
            <button type="button" data-action="protect" aria-pressed={ui.limit && !ui.warmed} onClick={()=>compare(true,false)}>{tx('冷车限流')}</button>
            <button type="button" data-action="metal" aria-pressed={!ui.limit} onClick={()=>compare(false,false)}>{tx('析锂模型')}</button>
            <button type="button" data-action="warm" aria-pressed={ui.warmed} onClick={()=>compare(true,true)}>
              <Thermometer aria-hidden="true"/>{tx(resume?'继续预热':'预热')}
            </button>
          </div>
        </>}/>
      <Transport label={tx('充电请求')} value={ui.power} step={.005} onChange={power=>change({ power, chargeHeld:false })}
        start={tx('请求')} readout={Math.round(request)+' '+kw} note={tx('估算从 10% 充至 80% 的时间，真实功率会变化')}/>
    </>
  }

  function breakdown(at:number) {
    const pages = THIEVES.map(k=>thiefPages[k])
    openSheet({ pages,at,route:true })
  }
  function annotations() {
    const plain = (items:string[],tone:string[]=[])=>items.map((name,i)=>
      <span key={i} data-off="true" data-tone={tone[i]}>{tx(name)}</span>)
    if (names === 'layers') return plain(['铜箔','石墨','隔膜','正极','铝箔'])
    if (names === 'gap') return plain(['石墨','隔膜','正极','电子走外面','锂离子走里面'],['','','','blue','orange'])
    if (names === 'fill') return plain(['石墨','隔膜','正极','','金属锂'],['','','','','blue'])
    if (names === 'regen' && ui.recovery) return <>
      <button type="button" data-off="true" data-tone="orange" onClick={()=>inspect(1)}>{tx('石墨')}</button>
      <span data-off="true">{tx('隔膜')}</span>
      <span data-off="true">{tx('正极')}</span>
      <button type="button" data-off="true" data-tone="blue" onClick={info}>{tx('车轮制动')}</button>
    </>
    if (names === 'thermal') return plain(['车外换热器','压缩机','暖风','电池包','加热丝'],['blue','','orange','','orange'])
    if (names === 'cut') return plain(['端盖','卷芯'])
    if (names === 'temperatures') return <>
      <span data-off="true" data-tone={cold.cabin<0?'blue':'orange'}>{tx('车厢')} {degree(cold.cabin)}</span>
      <span data-off="true" data-tone={cold.pack<0?'blue':'orange'}>{tx('电池')} {degree(cold.pack)}</span>
    </>
    if (names !== 'road') return null
    const result = computed()
    return <>
      {THIEVES.map((k,i)=><button key={k} type="button" data-off="true" style={{ '--tint':TINTS[k] } as CSSProperties}
        onClick={()=>breakdown(i)}><b>{tx(thiefNames[k])}</b> {Math.round(Math.max(0,result.lost[k]))} {km}</button>)}
      <span data-off="true" data-tone="flag">25°C · {Math.round(result.full)} {km}</span>
      <span data-off="true" data-tone="here">{Math.round(result.left*ui.road)} {km}</span>
    </>
  }
  function sheetView(s:Sheet) {
    const page = s.pages[s.at]
    const turn = (by:number)=>setSheet({ ...s,at:(s.at+by+s.pages.length)%s.pages.length })
    const kicker = s.route ? Math.max(0,Math.round(computed().lost[THIEVES[s.at]]))+' '+km : (s.at+1)+' / '+s.pages.length
    return <Card kicker={kicker} title={tx(page.title)} onClose={()=>setSheet(null)} closeLabel={tx('关闭')}
      onPrevious={()=>turn(-1)} onNext={()=>turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
      {s.pages === recoveryPages && !s.at && ui.recovery && <BrakeReading value={ui.recovery}/>}
      {s.pages === recoveryPages && s.at === 1 && ui.recovery && <LimitReading value={ui.recovery}/>}
      <p>{tx(page.text)}</p>
      {page.url && <a href={page.url} target="_blank" rel="noreferrer">{tx(page.source!)}</a>}
    </Card>
  }
}

function Facts({ items }:{ items:Fact[] }) {
  return <dl className="ev-facts">
    {items.map(([name,value,unit])=><div key={name}>
      <dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd>
    </div>)}
  </dl>
}

function Cooling({ hours,temp,label }:{ hours:number;temp:number;label:string }) {
  const y = (degrees:number)=>4+(25-degrees)*1.04
  const path = (key:'pack'|'cabin')=>Array.from({ length:61 },(_,i)=>i*4.8+','+y(parked(temp,i/5)[key])).join(' ')
  const x = 288*hours/NIGHT
  return <svg className="ev-cooling" viewBox="-3 0 294 56" role="img" aria-label={label} preserveAspectRatio="none">
    <line x1="0" x2="288" y1={y(0)} y2={y(0)} stroke="#98adbb" strokeDasharray="2 4"/>
    <line x1={x} x2={x} y1="0" y2="56" stroke="#f3f5f8" opacity=".68"/>
    {(['pack','cabin'] as const).map((key,i)=><g key={key} color={i ? '#7edafe' : '#ff9b69'}>
      <polyline points={path(key)} fill="none" stroke="currentColor" strokeWidth="1.8"/>
      <circle cx={x} cy={y(parked(temp,hours)[key])} r="3" fill="currentColor"/>
    </g>)}
  </svg>
}

/** The voltage of the last few seconds, with the line it may not cross. */
function draw(canvas: HTMLCanvasElement, values: number[]) {
  const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(2, window.devicePixelRatio || 1), g = canvas.getContext('2d'); if (!g || !w) return
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k) }
  const y = (v: number) => h - 8 - ((v - 2.3) / (4.5 - 2.3)) * (h - 14); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); const floor = y(CUT_OFF)
  g.strokeStyle = '#ff5a4c'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, floor); g.lineTo(w, floor); g.stroke(); g.setLineDash([])
  const low = values.length > 0 && values[values.length - 1] < CUT_OFF + 0.06; g.strokeStyle = low ? '#ff8f7d' : '#9be8ff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath()
  if (values.length === 1) { g.moveTo(0,y(values[0])); g.lineTo(w,y(values[0])) }
  else values.forEach((v, i) => { const x = w - (values.length - 1 - i) * (w / 260); if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v)) })
  g.stroke()
}
