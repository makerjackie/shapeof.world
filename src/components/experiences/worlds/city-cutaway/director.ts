import { rainAt, STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { compareStorm, measurement, secondOf, type Replay, type StormStep } from './replay'
import type { Frame } from './district'
import { heroX } from './car-motion'
import { advance, catchment, clamp, initialDrainage, mix, responses, smooth, type Drainage } from './model'
import { journey, maxExtent, maxSpan, opening, travelling, viewFor, type View, type ViewState } from './view'
import type { StepId } from './story'

// Keep only the user's settings while visiting other parts of the city.
// The 901 samples for each run can be reconstructed on return.
type StormBookmark = Pick<Replay, 'second' | 'clearAt' | 'lowAt'> & {
  step: StormStep; acted: boolean; away: boolean; gate?: boolean
}
export type Guide = ViewState & {
  visit:number; trial:number; spread:number; running:boolean; rain:number; away:boolean; gate?:boolean
  initial?:Drainage; hold?:View; replay?:Replay; bookmark?:StormBookmark
}
export const experiment = (s:StepId):s is StormStep=>s==='storm' || s==='tide'
export function start(step:StepId,visit=0):Guide {
  return {step,visit,acted:false,trial:0,detail:false,spread:1,running:true,rain:step==='tide'?134:84,away:false}
}
export const waterAtStart = (step:StepId)=>step==='tide'?initialDrainage(70,15):initialDrainage(44,2.1)
/** start() remains the adjustable-rain simulator for old links. New storm
 * entries use the common timed experiment, including direct chapter jumps. */
export function timed(p: Guide, t = 0, clearAt?: number, lowAt?: number): Guide {
  if (!experiment(p.step)) return p
  const replay = compareStorm(p.step, t, clearAt, lowAt)
  return {
    ...p, replay, rain: rainAt(replay.second), running: p.running && replay.second < STORM_SECONDS,
    trial: replay.changed ? 1 : 0, acted: !!replay.changed && p.acted,
  }
}

export function visitStep(step: StepId, previous: Guide) {
  const p = start(step, previous.visit + 1)
  let last = previous.bookmark
  if (previous.replay && experiment(previous.step)) {
    const { second, clearAt, lowAt } = previous.replay
    const { acted, away, gate } = previous
    last = { step: previous.step, acted, away, gate, second, clearAt, lowAt }
  }
  if (!experiment(step)) return last ? { ...p, bookmark: last } : p
  if (!last) return timed(p)
  // The baseline at the river is the clear-grate run. A detour through
  // the tour returns to the same selected run and watchpoint, paused.
  const same = last.step === step
  return timed({
    ...p, running: !!previous.replay && previous.running,
    acted: same ? last.acted : true, away: same && last.away, gate: same && last.gate,
  }, last.second, last.clearAt, last.lowAt)
}

export function seekStorm(p: Guide, t: number, play = false): Guide {
  if (!p.replay) return p
  const second = secondOf(t)
  return {
    ...p, replay: { ...p.replay, second }, rain: rainAt(second), running: play && second < STORM_SECONDS,
  }
}

/** Record the first intervention once. After that, switch which run fills
 * the scene at the same instant. A first intervention after the rain ends
 * explicitly starts a new replay from 00:00. */
export function compareAtCursor(p: Guide): Guide {
  const r = p.replay
  if (!r) return p
  const next = { ...p, acted: !p.acted, detail: false, hold: p.detail ? undefined : p.hold }
  if (r.changed) return { ...next, trial: p.trial + 1 }
  const ended = r.second === STORM_SECONDS
  const at = ended ? 0 : r.second
  return timed({ ...next, running: ended || p.running }, at,
    p.step === 'storm' ? at : r.clearAt, p.step === 'tide' ? at : r.lowAt)
}

/** Selection is persistent, while the machinery follows the recorded time. */
export function actionReached(p: Guide) {
  if (!p.replay) return p.acted
  const { second, clearAt, lowAt } = p.replay
  return p.acted && second >= ((p.step === 'storm' ? clearAt : lowAt) ?? Infinity)
}
export function grateBlocked(p: Guide) {
  if (p.step === 'storm') return !actionReached(p)
  return p.step === 'tide' && !!p.replay && p.replay.second < (p.replay.clearAt ?? 0)
}

const follow = (a:number,b:number,dt:number,ease:number)=>mix(a,b,1-Math.exp(-dt*ease))
/** All three views inspect the very same water balance and latch. */
export type Watchpoint = 'storm'|'tide'|'metro'
export function watchpoint(p:Guide):StepId {
  if(!experiment(p.step))return p.step
  if(p.gate)return 'metro'
  return p.away?(p.step==='storm'?'tide':'storm'):p.step
}
export function observe(p:Guide,station:Watchpoint):Guide {
  if(!experiment(p.step))return p
  return {...p,gate:station==='metro',away:station!=='metro'&&station!==p.step,hold:undefined,detail:false}
}
export function canClear(p: Guide) {
  return p.step === 'storm' && !!p.replay && !p.replay.changed && p.replay.second < STORM_SECONDS &&
    watchpoint(p) === 'storm' && !p.detail
}
function target(p:Guide,cut:number,aspect:number):View {
  const step=watchpoint(p)
  if(step==='metro'&&experiment(p.step))return viewFor({...p,step,acted:true},cut)
  if(step!==p.step)return viewFor({...p,step,acted:false},cut)
  return viewFor(p.replay ? { ...p, acted: actionReached(p) } : p,cut,aspect)
}
function lift(p:Guide,t:number,still:boolean) {
  if(p.step==='street')return still?0:smooth(3.72,7.35,t)
  if(p.step==='slice')return p.spread
  return p.step==='return'&&!p.acted?0:1
}

/** A single clock drives the wheels, water, train, camera, pump and sound.
 * Timed storm visits share a recording, adjustable rain integrates live. */
export class Director {
  private p: Guide
  private time=0
  private age=0
  private elapsed=0
  private travel=0
  private aspect=1.6
  private distance=0
  private train=20.3
  private action=0
  private cut=0
  private tide=0
  private blocked=0
  private rain=.41
  private barrier=0
  private from: View
  private leg?: ReturnType<typeof journey>
  private orbit?:View
  private startCut=0
  private still:boolean
  water:Drainage
  view:View

  constructor(p:Guide,still:boolean) {
    this.p=p; this.still=still
    this.water=p.replay?measurement(p.replay,p.acted):p.initial??waterAtStart(p.step)
    this.cut=lift(p,0,still)
    this.distance=p.step==='street'?(still?3.4:.68):4.7
    this.action=p.acted?1:0
    this.elapsed=p.acted?3.95:0
    this.tide=experiment(p.step)?(p.step==='tide' && actionReached(p)?0:1):p.step==='outfall'?this.action:0
    this.blocked=grateBlocked(p)?1:0
    this.rain=p.step==='return'?0:experiment(p.step)?Math.min(1,p.rain/(p.replay?160:110)):.41
    this.barrier=p.step==='metro'?this.action:experiment(p.step)?responses(this.water).barrier:0
    if(p.step==='metro')this.train=26.9
    if(p.hold&&p.step==='street')this.cut=p.spread
    this.orbit=p.hold
    this.from=this.view=p.hold??(p.step==='street'?opening(0,heroX(this.distance),0,still):target(p,this.cut,this.aspect))
  }

  resize(width:number,height:number){
    this.aspect=width/Math.max(1,height)
  }

  private switch(p:Guide) {
    const previous=this.p
    const entered=p.visit!==previous.visit || p.step!==previous.step
    const acted=p.trial!==previous.trial || p.acted!==previous.acted
    if(entered) {
      this.age=0; this.action=0
      this.water=p.initial??waterAtStart(p.step)
      if(p.step==='street'){
        this.time=0;this.train=20.3;this.distance=this.still?3.4:.68
        this.cut=0
      }
      if(p.step==='metro')this.train=25.4
    }
    if(acted||entered)this.elapsed=0
    const move=entered||p.detail!==previous.detail||watchpoint(p)!==watchpoint(previous)||(acted && (p.step==='return' || p.step==='metro' || (p.step==='cooling' && !this.orbit)))
    if(move || (previous.hold && !p.hold) || (p.step==='slice' && previous.spread!==p.spread && this.orbit)) {
      this.orbit=undefined
      this.travel=0
      this.startCut=this.cut
      this.from=this.view
      this.leg=journey(previous.step,p.step,this.from,target(p,lift(p,0,this.still),this.aspect))
      if(p.step==='street'||this.still)this.leg=undefined
    }
    this.p=p
  }

  tick(p:Guide,dt:number,reduced:boolean) {
    this.still=reduced
    if(this.p!==p)this.switch(p)
    const id=p.step
    const weather=experiment(id)
    const motion=(weather&&!p.running)||(reduced&&id==='street')?0:dt
    this.time+=motion;this.age+=motion;this.elapsed+=motion;this.travel+=dt
    const transitioning=this.leg && this.travel<this.leg.seconds && !reduced
    const travellingCut=transitioning&&this.leg && this.leg.seconds>0
    const wanted=lift(p,this.age,reduced)
    if(id==='street'){
      if(!this.orbit)this.cut=wanted
    } else if(travellingCut && this.leg){
      const closing=id==='return'&&!p.acted
      const t=this.travel/this.leg.seconds
      const openingCity=id==='return'&&p.acted
      const f=closing?smooth(.51,1,t):openingCity?smooth(.025,.46,t):smooth(0,.7,t)
      this.cut=mix(this.startCut,wanted,f)
    } else this.cut=reduced?wanted:follow(this.cut,wanted,dt,16)
    if(Math.abs(wanted-this.cut)<.0006 && !this.orbit)this.cut=wanted
    this.action=follow(this.action,p.acted?1:0,dt,id==='outfall'?1.31:id==='cooling'?1.06:4.34)
    if (p.replay) this.water=measurement(p.replay,p.acted)
    else if(weather && motion>0) {
      this.water=advance(this.water,{rain:p.rain,clear:id==='tide'||p.acted,tide:id==='storm'||!p.acted?1:0},motion*catchment.secondsPerSecond)
    }
    const response=responses(this.water)
    const slow=weather?response.slowdown:0
    const pace=id==='street'&&!reduced?mix(3.12,9.1,smooth(2.44,4.12,this.age)):9.1
    this.distance+=motion*pace*(1-.84*slow)
    this.train+=motion
    this.rain=p.replay?p.rain/160:follow(this.rain,id==='return'?0:weather?Math.min(1,p.rain/110):.41,dt,3.3)
    const blocked=grateBlocked(p)?1:0
    const tide=id==='outfall'?this.action:id==='storm'||(id==='tide'&&!actionReached(p))?1:0
    const stillFrame=p.replay && (!p.running || reduced)
    this.blocked=stillFrame?blocked:follow(this.blocked,blocked,dt,6.36)
    this.tide=stillFrame?tide:follow(this.tide,tide,dt,2.41)
    // Depth already eases the barrier over a 12 mm interval. A second
    // delay here could let the gate drift after a visitor froze the water.
    const manualGate=id==='metro'&&p.acted?smooth(.81,1.91,this.elapsed):0
    this.barrier=weather?response.barrier:follow(this.barrier,manualGate,dt,5.1)
    const pump=weather?response.pump:id==='outfall'?smooth(.72,.97,this.tide):0
    const gravity=weather?clamp((this.water.outletRate-this.water.pumpRate)/catchment.gravity)
      :mix(1,catchment.highTailwater/catchment.gravity,this.tide)
    const fill=weather?response.fullness:.243+.544*this.tide
    const shot=id==='street'?opening(this.age,heroX(this.distance),this.cut,reduced):target(p,this.cut,this.aspect)
    this.view=this.orbit??(transitioning && this.leg?travelling(this.from,shot,this.leg,this.travel):shot)
    const f:Frame={
      stage:id,visit:p.visit,replay:p.replay?watchpoint(p):undefined,time:this.time,distance:this.distance,cut:this.cut,train:this.train,action:this.action,
      elapsed:this.elapsed,rain:this.rain,pump,gravity,slow,tide:this.tide,fill,blocked:this.blocked,rise:this.barrier,
      pond:weather?response.depthMm/1000:id==='return'?.003:.011,
      flow:weather?this.water.inletRate/catchment.inlet:id==='return'?.182:.572,
      // Cumulative volume advances the ripples without phase jumps as
      // discharge changes. Rewinding restores their phase too.
      inletPhase:weather?this.water.inletTotal/(catchment.inlet*catchment.secondsPerSecond):this.time,
    }
    return {f, moving:!!transitioning||(!this.orbit&&id==='street'&&this.age<16.26&&!reduced),manual:!!this.orbit}
  }

  orbitBy(dx:number,dy:number,factor:number,pan=false) {
    const shot=this.orbit??this.view
    const v:View=[...shot]
    if(pan){
      const span=v[5]
      v[0]=clamp(v[0]-dx*span*Math.cos(v[3]),-121,124)
      v[1]=clamp(v[1]+dy*span,-14,54)
      v[2]=clamp(v[2]+dx*span*Math.sin(v[3]),-26,10)
    }else{
      v[3]=clamp(v[3]-dx*2.32,-1.489,1.489)
      v[4]=clamp(v[4]+dy*1.96,-.119,1.315)
    }
    const zoom=clamp(factor,Math.max(.58/v[5],.53/v[6]),Math.min(maxSpan/v[5],maxExtent/v[6]))
    v[5]*=zoom; v[6]*=zoom
    this.orbit=this.view=v
  }
}
