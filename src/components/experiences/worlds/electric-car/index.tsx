import {
  ArrowCounterClockwise, ArrowUpRight, CaretRight, FlagCheckered, CarProfile, Footprints, Gauge,
  Lightning, Thermometer, MapPin, Package, Pause, Play, Plugs, BatteryCharging, Stack, SteeringWheel, Intersect, Disc, MagnifyingGlassPlus, MagnifyingGlassMinus,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, MoreSteps, Pin, Slider, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { compareHill, cueBraking, demoHill, hillShare, lastAttempt, readHillStep, resetHill, restoreHill, returnToFirst } from './hill'
import { HillView, hillSummary } from './HillView'
import { hillCard } from './hill-card'
import { sectionPhoto } from './HillSketch'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { description, NOTES } from './copy'
import { advance, BAG_KG, bearing, chargeComplete, commands, experiment, EXTRAS, hasShow, isMotor, itinerary, loadedBags, matchedCruise, ONE_TURN, onRoad, pedal, publish, restore, ROUTE, start, visitStop, type Part, type Stop, type Visit } from './tour'
import { CAR, chargeEnvelopeKW, kineticWh, stepCar } from './model'
import { electricalPhase, phaseCurrent, PHASE_COLORS } from './edrive-kinematics'
import { Showroom } from './scene'
import { loadSedan } from './asset-config'
import { THERMAL_STOPS, heatPosition, temperatureColor } from './thermal'
import { useCarSound } from './sound'
import '~/components/experiences/automotive/paper.css'
import './styles/electric-car.css'

type Translate=(s:string)=>string
type Rows=[string,string][]
const kw=(n:number)=>Math.abs(n).toFixed(1)+' kW'
const temp=(n:number)=>n.toFixed(1)+' °C'
const pct=(n:number)=>Math.round(n*100)+'%'
const rev=(n:number)=>Math.round(n)+' rpm'
const velocity=(n:number)=>Math.round(n)+' km/h'
const cm=(n:number)=>(n>0?'+':'')+Math.round(n*1000)/10+' cm'
const lines=(s:Visit,tx:Translate):Rows=>{
  const c=s.car,r=s.id
  const rotations=(turns:number)=>turns.toFixed(2)+' '+tx('圈')
  const speed:[string,string]=[tx('车速'),velocity(c.speedKmh)]
  const power:[string,string]=[tx(c.power<-.001?'电池充入':'电池输出'),kw(c.power)]
  const rotor:[string,string]=[tx('电机'),rev(c.rpm)]
  const recovered:[string,string]=[tx('已回收'),c.recoveredWh.toFixed(1)+' Wh']
  switch(r) {
    case 'frame':return [speed,power]
    case 'launch':return [speed,power,[tx('扭矩'),Math.round(c.torque)+' N·m']]
    case 'pack':return [...(s.detail?[[tx('一个模组'),'33.3 V'] as [string,string]]:[]),
      [tx('整包标称'),'399.6 V'],[tx('开路电压'),Math.round(c.voltage)+' V'],[tx('电量'),pct(c.soc)]]
    case 'inverter':return [[tx('电频率'),Math.round(c.frequency)+' Hz'],[tx(s.generator?'直流输出':'直流输入'),Math.round(c.voltage)+' V'],power]
    case 'motor':return [rotor,[tx('扭矩'),Math.round(c.torque)+' N·m']]
    case 'gears':return s.detail
      ? [[tx('后轮'),rotations(s.angle/ONE_TURN)],[tx('中间轴反转'),rotations(s.angle*3/ONE_TURN)],[tx('输入轴'),rotations(s.angle*9/ONE_TURN)]]
      : [[tx('后轮'),rev(c.rpm/9)],[tx('中间轴反转'),rev(c.rpm/3)],rotor]
    case 'grade':return [power,speed,[tx('爬坡用掉'),kw(c.gradeKW)]]
    case 'lift':return [recovered,speed,power]
    case 'brake':return [recovered,speed,[tx('摩擦生热'),c.frictionWh.toFixed(1)+' Wh']]
    case 'heat':return [[tx('电驱总成'),temp(c.motorC)],[tx('电池'),temp(c.packC)],[tx('排热'),kw(c.coolingKW)]]
    case 'plug':return [[tx('充电功率'),kw(c.chargeKW)],[tx('已充入'),(c.chargedWh/1000).toFixed(2)+' kWh'],
      [tx('已用时间'),Math.round(c.chargeSeconds)+' s']]
    case 'rear':return [[tx('后排空间变化'),cm(-s.slide)],[tx('前座位置'),cm(s.slide)]]
    case 'cargo':return [[tx('行李'),loadedBags(s)*BAG_KG+' kg'],[tx('含驾驶员'),c.mass+' kg']]
    default:return []
  }
}

function probes(s:Visit):Part[] {
  if (s.hill) return s.hill.second && s.skin && !s.detail && s.paused ? ['wheel','pack'] : []
  if(!s.pins)return []
  switch(s.id) {
    case 'car':case 'whole':return ['shell','wheel']
    case 'layers':return s.open>.5?['shell','cabin','pack','wheel']:['shell','wheel']
    case 'pack':return s.detail?['pack']:['pack','inverter']
    case 'inverter':return ['inverter']
    case 'gears':return ['gear']
    case 'motor':case 'rotor':return ['motor']
    case 'front':return ['front']
    case 'rear':return ['rear']
    case 'cargo':return ['cargo']
    case 'plug':return s.skin===0?['charge']:['charge','pack']
    case 'heat':return ['cooling','pack','motor']
    default:return s.id==='brake'&&s.detail?['wheel']:onRoad(s.id)&&s.skin===0 ? ['shell','wheel']:['cooling','pack','inverter','motor']
  }
}

function HeatDot({celsius}:{celsius:number}) {
  return <i className="ec-swatch" aria-hidden="true" style={{backgroundColor:temperatureColor(celsius).getStyle()}}/>
}

function eyebrow(s:Visit,tx:Translate) {
  if(s.id==='rotor')return tx('停机拆解')
  if(s.id==='gears'&&s.detail)return tx('转动演示 · 9∶1')
  if(s.id==='inverter'||s.id==='motor')return tx(s.generator?'6% 下坡':'4% 上坡')+' · '+tx('转动慢放 120 倍')
  if(isMotor(s.id))return tx('转动慢放 120 倍')
  if(onRoad(s.id)) {
    if(s.id==='brake')return <span>{tx(s.full?'满电起步':'起始电量 62%')} · {tx(s.detail?'制动盘热图':'制动盘')}{' '}
      <span className="ec-degrees">{s.detail&&<HeatDot celsius={s.car.brakeC}/>}{temp(s.car.brakeC)}</span></span>
    if(s.car.speedKmh<.1)return tx('已停稳')
    if(s.car.regenKW>.01)return tx('后轮 → 电池')
    if(s.car.frictionKW>0&&s.car.torque<=0)return tx('摩擦制动')
    if(s.car.torque<0)return tx('电机减速')
    if(s.id==='grade'&&matchedCruise(s))return tx('定速巡航')
    return tx('电池 → 后轮')
  }
  switch(s.id) {
    case 'heat':return tx('温度快进 30 倍')+(s.open>.5?' · '+tx('温度着色'):'')
    case 'plug':return tx('直流快充 · 快进 120 倍')+' · '+pct(s.car.soc)
    case 'frame':return tx('后轮驱动')
    case 'pack':return tx('动力电池')
    case 'layers':return tx('分层示意')
    case 'front':return tx('前排')
    case 'rear':return tx('后排')
    case 'cargo':return tx('行李厢')
    case 'whole':return tx('整车示意')
    default:return tx('纯电动 · 后轮驱动')
  }
}

const gradient='linear-gradient(90deg,'+THERMAL_STOPS.map(([t,col])=>col+' '+pct(heatPosition(t))).join(',')+')'
function Thermogram({s}:{s:Visit}) {
  const marks=s.id==='heat'?[s.car.motorC,s.car.packC]:[s.car.brakeC]
  return <div className="ec-temperature" aria-hidden="true">
    <span>23 °C</span>
    <div style={{background:gradient}}>
      {marks.map((t,i)=><i key={i} style={{left:pct(heatPosition(t))}}/>)}
    </div>
    <span>73 °C</span>
  </div>
}

function ChargeCurve({s}:{s:Visit}) {
  const c=s.car, x=(soc:number)=>11+Math.max(0,(soc-.6)/.4)*187
  const y=(kw:number)=>52-kw/CAR.dcMaxKW*34
  const curve=Array.from({length:61},(_,i)=>{
    const soc=.6+.4*i/60
    return (i?'L':'M')+x(soc).toFixed(2)+' '+y(chargeEnvelopeKW(soc,c.packC)).toFixed(2)
  }).join(' ')
  const here=x(c.soc), power=y(c.chargeKW)
  return <svg className="ec-curve" viewBox="0 0 216 75" aria-hidden="true">
    <path d="M11 52H198M105 14V52" stroke="#93b9ca" strokeWidth=".75" strokeOpacity=".57" strokeDasharray="2 2" />
    <path d={curve+'L198 52H11Z'} fill="#7bd9da" fillOpacity=".08" />
    <path d={curve} stroke="#81e6d8" strokeWidth="1.75" fill="none"/>
    <path d={'M'+x(s.limit)+' 13V52'} stroke="#f9c88b" strokeWidth="1.3"/>
    <path d={'M'+here+' '+power+'V52'} stroke="#e3fff8" strokeOpacity=".65"/>
    {[.6,.8,1].map(n=><text key={n} fill="#ccd9e2" x={x(n)} y="67" textAnchor="middle">{pct(n)}</text>)}
    <text fill="#add7d3" x="10" y="11">150 kW</text>
    <circle cx={here} cy={power} r="7" fill="#94fff3" fillOpacity=".2"/>
    <circle cx={here} cy={power} r="3.4" fill="#f4fffe"/>
  </svg>
}

function Comparison({s,tx}:{s:Visit,tx:Translate}) {
  const c=s.car
  if(s.id==='brake') {
    if(!s.trial||s.pedal>0)return null
    const initial=kineticWh(c.mass,100)
    const motion=kineticWh(c.mass,c.speedKmh)
    const other=initial-motion-c.frictionWh-c.recoveredWh
    if(other<-.1)return null
    const rows=[
      [tx('已回收'),c.recoveredWh,'#72f2d3'],[tx('制动盘发热'),c.frictionWh,'#ffab72'],
      [tx('其他损耗'),Math.max(0,other),'#a5a7d5'],[tx('仍在运动'),motion,'#64798f'],
    ] as const
    return <div className="ec-balance" role="group" aria-label={tx('能量分配')}>
      <div className="ec-total"><span>{tx('初始动能')} {initial.toFixed(1)} Wh</span>
        <strong>{tx('回收占比')} {pct(c.recoveredWh/initial)}</strong></div>
      <div className="ec-share">
        {rows.map(([label,value,color])=><i key={label} style={{width:value/initial*100+'%',background:color}}/>)}
      </div>
      <div className="ec-key">
        {rows.map(([label,value,color])=><span key={label}><i style={{background:color}}/>{label}
          <span className="ec-balance-number">{value.toFixed(1)} Wh</span></span>)}
      </div>
    </div>
  }
  if(!matchedCruise(s))return null
  const level=stepCar({...c},{loadKg:c.mass-CAR.curbKg,grade:0,cruiseKmh:60},0).power
  const rows=[[tx('平路'),level,'#89bebd'],[s.grade+'%',c.power,'#f8b867']] as const
  return <div className="ec-comparison" aria-hidden="true">
    {rows.map(([name,value,color],i)=><div key={i}>
      <span>{name}</span>
      <div><i style={{width:pct(Math.min(1,Math.max(0,value/60))),background:color}}/></div>
      <span>{kw(value)}</span>
    </div>)}
  </div>
}

function Scope({s}:{s:Visit}) {
  const phase=electricalPhase(s.angle*CAR.ratio,s.car.torque)
  return <svg className="ec-phases" viewBox="0 0 198 52" aria-hidden="true">
    <path d="M1 26H197M99 3V49" stroke="#adbfcd" strokeWidth=".75" strokeOpacity=".52" />
    {PHASE_COLORS.map((color,i)=>{
      const y=(x:number)=>26-19*phaseCurrent(phase+(x-99)*Math.PI/90,i)
      return <g key={color} stroke={color} strokeWidth="1.55">
        <path d={Array.from({length:67},(_,k)=>(k?'L':'M')+(k*3)+' '+y(k*3).toFixed(2)).join('')} fill="none"/>
        <circle cx="99" cy={y(99)} r="2.6" fill={color}/>
      </g>
    })}
  </svg>
}

export function ElectricCar({controls}:{controls:ExperienceControls}) {
  const tx=useExperienceI18n(),incoming=useIncomingShareState(),sound=useCarSound()
  const reduced=useWorldReducedMotion()
  const [initial]=useState(()=>readHillStep(incoming)
    ? restoreHill(start('brake'),incoming)
    : restore(incoming,worldPrefersReducedMotion()))
  const savedHill=useRef<Visit|null>(null)
  const [ledger,setLedger]=useState(false)
  const live=useRef(initial)
  const [ui,draw]=useState(()=>({...initial,car:{...initial.car}}))
  const [selected,pick]=useState<Part|null>(null)
  const [broken,fail]=useState(false)
  const [compact,simplify]=useState(false)
  const [attempt,retry]=useState(0)
  const host=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),pins=useRef<HTMLDivElement>(null)
  const theatre=useRef<Showroom|null>(null)
  const read=useCallback(()=>{
    const s=live.current
    draw({...s,car:{...s.car},view:{...s.view},hill:s.hill?{...s.hill}:undefined})
  },[])
  const sync=()=>{
    if(!live.current.hill)stepCar(live.current.car,commands(live.current),0)
    theatre.current?.invalidate()
    read()
  }
  const {id,hill}=ui
  const simple=broken||!!hill&&compact
  const point=hill?.second&&(selected==='wheel'||selected==='pack')?selected:null
  const markers=simple?[]:probes(ui)
  const marked=markers.length>0
  const inspect=!!hill&&(!!selected||ledger)
  // A final braking tick can go to sleep before React mounts its two pins.
  useEffect(()=>{theatre.current?.invalidate()},[marked,inspect])
  const here=hill?(hill.second?'compare':'descent'):id
  const row=ROUTE.find(item=>item[0]===id)!
  const title=tx(id==='motor'&&ui.detail?'隔着一道缝，也推得动':id==='motor'&&ui.generator?'磁场落在后面':row[2])
  const rows=lines(ui,tx)
  const [main]=rows
  const stopped=ui.car.speedKmh<.1
  const resting=ui.id==='plug'&&chargeComplete(ui)
  const text=tx(description(ui))
  useShareableState(hill?{
    state:hillShare(ui),summary:hillSummary(hill,tx,true),question:tx('同一段下坡，能多收回多少电？'),
  }:{state:publish(ui),summary:[title,...rows.slice(0,2).map(r=>r.join(' '))].join(' · ')})
  // The URL and the card must describe the same published UI tick, even
  // when the renderer was a frame ahead at the instant the dialog opened.
  const published=useRef({hill,tx,simple})
  published.current={hill,tx,simple}
  useShareCapture(useCallback(()=>{
    const {hill:h,tx,simple}=published.current
    if(h&&simple) {
      const photo=sectionPhoto(h.frame)
      return photo ? hillCard(photo,.5,.5,h,tx)??photo.toDataURL('image/jpeg',.94) : null
    }
    return theatre.current?.snapshot(h?.second ? (canvas,x,y)=>hillCard(canvas,x,y,h,tx) : undefined)??null
  },[]))

  useEffect(()=>{
    if(broken) {
      const screen=canvas.current!
      const restored=()=>{simplify(false);fail(false)}
      screen.addEventListener('webglcontextrestored',restored)
      return ()=>screen.removeEventListener('webglcontextrestored',restored)
    }
    let mounted=true
    const lost=(e:unknown)=>{
      if(!mounted)return
      console.warn('Electric car is switching to the simplified view', e)
      live.current.paused=true
      pick(null)
      read()
      fail(true)
    }
    const node=host.current!
    node.removeAttribute('data-ready')
    // Build the running gear while the body downloads and its Draco
    // worker decodes. Never construct either assembly in a slider frame.
    Promise.all([
      loadSedan(),
      import('./platform').then(m=>mounted?m.createPlatform():null),
      import('./edrive').then(m=>mounted?m.createDrive():null),
    ]).then(([asset,platform,drive])=>{
      if(!mounted||!platform||!drive)return
      const stage=new Showroom(canvas.current!,node,pins.current!,()=>live.current,sound,worldPrefersReducedMotion(),
        asset,platform,drive)
      theatre.current=stage
      stage.onInspect=part=>{
        if(part&&live.current.hill){live.current.paused=true;read()}
        setLedger(false)
        pick(part)
        if(part)sound.hit('panel')
      }
      // A new integer on the 3D pedestal must reach the dashboard before
      // the same paint. Keep normal telemetry on React's batched path.
      stage.onReading=sameFrame=>{ if(sameFrame)flushSync(read);else read() }
      stage.onFailure=lost
      stage.onSimplify=()=>{pick(null);simplify(true)}
    }).catch(lost)
    const screen=canvas.current!
    const context=(e:Event)=>{
      e.preventDefault()
      live.current.paused=true
      pick(null)
      read()
      fail(true)
    }
    screen.addEventListener('webglcontextlost',context)
    return ()=>{
      mounted=false
      screen.removeEventListener('webglcontextlost',context)
      theatre.current?.dispose();theatre.current=null
    }
  },[read,sound,attempt,broken])
  useEffect(()=>{
    if(theatre.current)theatre.current.calm=reduced
    if(reduced&&live.current.hill&&!live.current.paused){live.current.paused=true;read()}
  },[reduced,read])
  useEffect(()=>{
    if(!selected&&!ledger)return
    const close=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]')||
        host.current?.closest('[inert], [data-panel-open="true"], [data-overlays-hidden="true"]'))return
      e.preventDefault();pick(null);setLedger(false)
    }
    document.addEventListener('keydown',close)
    return ()=>document.removeEventListener('keydown',close)
  },[selected,ledger])

  // A missing GPU can still run the experiment. Do not start a second clock
  // alongside a working WebGL renderer, and never count a background tab.
  useEffect(()=>{
    if(!broken||ui.paused)return
    let last=0, raf=0
    const page=host.current?.closest('.experience-page')
    const tick=(now:number)=>{
      if(document.hidden||page?.getAttribute('data-panel-open')==='true') {
        last=0;raf=requestWorldFrame(tick);return
      }
      const s=live.current
      if(last)advance(s,Math.min(.1,(now-last)/1000))
      last=now
      read()
      if(!s.paused)raf=requestWorldFrame(tick)
    }
    const hidden=()=>{last=0}
    const resume=subscribeWorldPlayback({onPause:hidden,onResume:hidden})
    document.addEventListener('visibilitychange',hidden)
    raf=requestWorldFrame(tick)
    return ()=>{resume();cancelWorldFrame(raf);document.removeEventListener('visibilitychange',hidden)}
  },[broken,ui.paused,read])

  const restoreScene=()=>{
    simplify(false)
    if(theatre.current)theatre.current.resumeDetail()
    else {fail(false);retry(x=>x+1)}
  }
  const enter=(stop:Stop,reset=false)=>{
    const previous=live.current
    if(previous.hill) {
      previous.paused=true
      savedHill.current=previous
    }
    setLedger(false)
    const s=visitStop(stop,reset||previous.hill?undefined:previous,reduced)
    live.current=s
    if(theatre.current)theatre.current.revision++
    pick(null)
    if(stop!==previous.id) sound.hit(stop==='layers'||isMotor(stop)?'release':'latch')
    sync()
  }
  const change=(values:Partial<Visit>,tried=true)=>{
    Object.assign(live.current,values)
    if(tried)live.current.tried=true
    pick(null);sync()
  }
  const perform=()=>{
    const s=live.current
    if(s.id==='rotor'||s.id==='rear'||s.id==='pack')sound.hit('release')
    experiment(s);pick(null);sync()
  }
  const hands=(value:number)=>{
    pedal(live.current,value)
    pick(null);sync()
  }
  const pause=()=>{
    const s=live.current
    if(s.id==='gears'&&s.detail&&s.angle>=ONE_TURN) change({angle:0,paused:false})
    else change({paused:!s.paused},false)
  }
  const editHill=(edit:(s:Visit)=>void)=>{
    const s=live.current
    if(!s.hill)return
    pick(null);setLedger(false)
    edit(s)
    sync()
  }
  const enterHill=(where:'descent'|'compare'|'reset')=>{
    const previous=live.current.hill?live.current:savedHill.current
    const h=previous?.hill
    let s:Visit
    if(where==='reset'||!previous||!h) {
      s=resetHill(start('brake'),lastAttempt(h),h?.slow)
    } else {
      s=previous
      s.paused=true
      if(where==='descent')returnToFirst(s)
    }
    if(where==='compare'&&!s.hill?.second){compareHill(s,reduced);cueBraking(s)}
    savedHill.current=null
    live.current=s
    pick(null);setLedger(false)
    if(theatre.current)theatre.current.revision++
    sync()
  }
  const chapters=[
    {id:'strip',label:tx('拆车'),icon:Stack},
    {id:'drive',label:tx('电机'),icon:Lightning},
    {id:'road',label:tx('试驾'),icon:SteeringWheel},
    {id:'hill',label:tx('山路'),icon:FlagCheckered},
  ] as const
  type Group=typeof chapters[number]['id']
  const more=EXTRAS.map(([stop,,heading])=>({id:stop,title:tx(heading),enter:()=>enter(stop)}))
  const steps=itinerary(here).map((stop):Step<Group>=>{
    if(stop==='descent')return {id:stop,chapter:'hill',title:tx('下坡到站'),enter:()=>enterHill(stop),
      show:()=>editHill(s=>{demoHill(s,reduced);cueBraking(s)}),seconds:ui.tried?14:7}
    if(stop==='compare')return {id:stop,chapter:'hill',title:tx(hill?.full===false?'电池快满了，再刹一次':'满电再刹一次'),
      enter:()=>enterHill(stop),seconds:15}
    const [,group,heading]=ROUTE.find(([id])=>id===stop)!
    return {id:stop,chapter:stop==='whole'||group==='energy'?'hill':group==='space'?'strip':group,
      title:tx(heading),enter:()=>enter(stop),
      show:hasShow(stop)&&EXTRAS.some(([id])=>id===stop)?perform:undefined,
      seconds:stop==='plug'||stop==='lift'?11:stop==='gears'?9:7}
  })
  const play={playing:!ui.paused,onPlay:pause,playLabel:tx(ui.paused?'继续':'暂停')}
  const backToSpeed=()=>{
    const s=live.current
    s.full=!s.full
    s.tried=true
    perform()
  }
  function action() {
    if(id==='inverter')return <Action outline icon={Lightning} onClick={perform}>{tx(ui.generator?'上坡驱动':'下坡发电')}</Action>
    if(id==='gears')return <Action outline icon={ArrowCounterClockwise} onClick={perform}>{tx(ui.detail?'接回电机':'试转九圈')}</Action>
    if(id==='heat')return <Action outline icon={Thermometer} onClick={()=>change({open:ui.open>.5?0:1},false)}>{tx(ui.open>.5?'还原金属色':'显示温度着色')}</Action>
    if(id==='pack'||id==='motor')return <Action outline icon={ui.detail?MagnifyingGlassMinus:MagnifyingGlassPlus} onClick={perform}>
      {tx(id==='pack'?(ui.detail?'放回模组':'提起一个模组'):(ui.detail?'看整个电机':'钻进电机'))}
    </Action>
    if(id==='brake'&&ui.tried) return <Action outline icon={BatteryCharging} onClick={backToSpeed}>{tx(ui.full?'换回 62%':'换满电试试')}</Action>
    if(id==='lift'&&ui.tried&&ui.pedal<=0)return <Action outline icon={ArrowCounterClockwise} onClick={perform}>{tx('再试一次')}</Action>
    if(id==='plug')return <Action outline icon={Plugs} onClick={perform}>{tx(resting?'再充一次':ui.plugged?'拔下充电枪':'插入充电枪')}</Action>
    if(id==='cargo'&&ui.bags>0)return <Action outline icon={SteeringWheel} onClick={()=>enter('grade')}>{tx('带着行李试驾')}</Action>
    if(id==='cargo')return <Action outline icon={Package} onClick={perform}>{tx('装满三只')}</Action>
    if(id==='grade'&&ui.cruise<0)return <Action outline icon={Gauge} onClick={()=>change({pedal:0,cruise:60,paused:false})}>{tx('恢复巡航')}</Action>
    if(id==='layers'||id==='whole')return <MoreSteps title={tx('还想看')} steps={more}/>
    if((id==='launch'||id==='lift')&&ui.tried&&ui.pedal>0)return <Action outline icon={Footprints} onClick={()=>hands(0)}>{tx('松开电门')}</Action>
    if(stopped&&onRoad(id))return <Action outline icon={ArrowCounterClockwise} onClick={()=>enter(id)}>{tx('重新起步')}</Action>
    return null
  }

  function adjust() {
    if(id==='car'||id==='frame'||id==='whole')return null
    if(onRoad(id)){
      const meter=ui.cruise>=0?tx('巡航'):ui.pedal===0?tx('松开'):pct(Math.abs(ui.pedal))
      return <Transport {...play} label={tx('制动或加速')} min={-1} max={1} step={.01} value={ui.pedal}
        start={tx('制动')} end={tx('加速')} readout={meter} onChange={hands}/>
    }
    if(id==='gears'&&ui.detail)return <Transport {...play} label={tx('输入轴圈数')} min={0} max={9} step={.01} value={ui.angle*9/ONE_TURN} start={tx('输入轴')} readout={(ui.angle*9/ONE_TURN).toFixed(2)+' / 9'} onChange={turns=>change({angle:turns/9*ONE_TURN,paused:true})}/>
    if(id==='front')return <Transport {...play} label={tx('目标车速')} min={0} max={110} step={1} value={ui.cruise} start={tx('巡航')} readout={velocity(ui.cruise)} onChange={cruise=>change({cruise,paused:false})}/>
    if(id==='rear')return <Transport {...play} label={tx('前座位置')} min={-.105} max={.105} step={.005} value={ui.slide} start={tx('前移')} end={tx('后移')} readout={cm(ui.slide)} onChange={slide=>change({slide})}/>
    if(id==='cargo')return <Transport {...play} label={tx('行李数量')} min={0} max={3} step={1} value={ui.bags} start={tx('行李箱')} readout={ui.bags+' / 3'} onChange={bags=>change({bags,paused:false})}/>
    if(id==='plug')return <Transport {...play} label={tx('充电上限')} min={.7} max={1} step={.01} value={ui.limit} start={tx('充电上限')} readout={pct(ui.limit)} onChange={limit=>change({limit},false)}/>
    if(id==='heat')return <Transport {...play} label={tx('坡度')} min={0} max={15} step={1} value={ui.grade} start={tx('坡度')} readout={ui.grade+'%'} onChange={grade=>change({grade,paused:false})}/>
    const labels=id==='layers'?['合上','拆开']:id==='rotor'?['装入','抽出']:id==='pack'||id==='inverter'?['合盖','开盖']:['闭合','剖开']
    return <Transport {...play} label={tx('拆开程度')} value={ui.open} start={tx(labels[0])} end={tx(labels[1])} readout={pct(ui.open)} onChange={open=>change({open,detail:false,...(ui.detail?{view:bearing()}:{})},id==='rotor'||!hasShow(id))}/>
  }
  const control=hill?null:adjust(),primary=hill?null:action()
  const partInfo=selected&&!point&&!broken&&<Card kicker={tx('部件详解')} title={tx(NOTES[selected][0])} onClose={()=>pick(null)} closeLabel={tx('关闭')}>
    <p>{tx(NOTES[selected][1])}</p>
    {NOTES[selected][2]!==id&&<Action outline icon={ArrowUpRight} onClick={()=>enter(NOTES[selected][2])}>{tx('近看这里')}</Action>}
  </Card>
  const opening=id==='car'
  return <WorldStage id="electric-car" label={tx('拆开一辆新能源汽车')} controls={controls} shade="none">
    <div ref={host} className="ec-room" data-place={here} data-car-paper={opening||id==='layers'||id==='whole'||undefined} data-descent={!!hill||undefined} data-inspect={inspect||undefined} data-road={onRoad(id)||undefined} data-caption={!!primary||undefined}
      data-cabin={id==='rear'||id==='front'||undefined} data-pause={ui.paused||undefined}>
      <canvas key={attempt} hidden={simple} ref={canvas} aria-label={tx('可旋转、缩放和点选的纯电汽车模型')} />
    </div>
    <div className="ec-shade" data-experience-overlay="true"/>
    <div className="ec-dots" ref={pins} data-experience-overlay="true">
      {markers.map(part=><div key={part} data-point={part} data-selected={point===part||undefined}>
        <Pin label={tx(NOTES[part][0])} onClick={()=>{setLedger(false);pick(part)}}/>
      </div>)}
    </div>
    {hill?<HillView s={ui} edit={editHill} calm={reduced} compare={()=>enterHill('compare')} restart={()=>enterHill('reset')}
      point={point} selectPoint={pick} partInfo={partInfo} ledger={ledger} simple={simple} restoreScene={restoreScene} onLedger={yes=>{
        pick(null);setLedger(yes)
        if(yes) {live.current.paused=true;sync()}
      }}/> : <>
    <WorldTitle key={id} opening={opening} className="ec-title" kicker={eyebrow(ui,tx)}
      title={opening?<>{tx('拆开一辆')}<br/>{tx('新能源汽车')}</>:title}
      text={text} more={id==='inverter'&&ui.open>.4?<Scope s={ui}/>:
        id==='plug'?<ChargeCurve s={ui}/>:
        id==='heat'&&ui.open>.5||id==='brake'&&ui.detail?<Thermogram s={ui}/>:
        id==='grade'||id==='brake'?<Comparison s={ui} tx={tx}/>:null}>
      {primary}
    </WorldTitle>
    {main && <Readout className="ec-values">
      <button type="button" onClick={()=>{pick(null);setLedger(!ledger)}} aria-expanded={ledger}>
        <small>{main[0]}</small>
        <strong>{id==='heat'&&ui.open>.5&&<HeatDot celsius={ui.car.motorC}/>}{main[1]}</strong>
        <CaretRight aria-hidden="true"/>
      </button>
    </Readout>}
    {ledger&&main&&<Card title={title} onClose={()=>setLedger(false)} closeLabel={tx('关闭')}>
      <dl className="ec-measures">{rows.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </Card>}
    {id==='grade'&&<div className="ec-grade wk-glass" data-experience-overlay="true">
      <span>{tx('坡度')}</span>
      <Slider label={tx('坡度')} min={0} max={15} step={1} value={ui.grade} readout={ui.grade+'%'} onChange={grade=>change({grade,paused:false})}/>
      <output>{ui.grade}%</output>
    </div>}
    {control}
    {opening&&<Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>}
    <Tools>
      {!control&&<Tool icon={ui.paused?Play:Pause} label={play.playLabel} onClick={pause}/>}
      {id==='motor'&&<Tool icon={Lightning} label={tx(ui.generator?'上坡驱动':'下坡发电')} pressed={ui.generator} onClick={()=>change({generator:!ui.generator},false)}/>}
      {id==='brake'&&<Tool icon={Disc} label={tx(ui.detail?'看整车制动':'近看制动盘')} pressed={ui.detail} onClick={()=>change({detail:!ui.detail,view:bearing(),skin:ui.skin||1},false)}/>}
      {(onRoad(id)||id==='plug')&&<Tool icon={ui.skin===2?CarProfile:Intersect} label={tx(ui.skin===2?'装上车身':ui.skin===1?'移走车身':'剖开车身')} pressed={ui.skin!==0} onClick={()=>change({skin:(ui.skin+1)%3,detail:false,...(ui.detail?{view:bearing()}:{})},false)}/>}
      <Tool icon={MapPin} label={tx('部件标记')} pressed={ui.pins} onClick={()=>change({pins:!ui.pins},false)}/>
      <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={()=>enter(id,true)}/>
    </Tools>
    </>}
    <StepBar world="electric-car" label={tx('选择章节')} chapters={chapters} steps={steps} now={here} shown={ui.tried}/>
    {!hill&&partInfo}
    {broken&&!hill&&<Card title={tx('三维画面暂时不可用')}>
      <p>{tx('请在支持 WebGL 2 的浏览器中打开。')}</p>
      <Action outline onClick={restoreScene}>{tx('重试')}</Action>
    </Card>}
  </WorldStage>
}
export { ElectricCar as worldRenderer }
