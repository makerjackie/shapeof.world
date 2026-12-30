import { rainAt, STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { compareStorm, measurement, secondOf, type Replay, type StormStep } from './replay'
import type { Frame } from './district'
import { advance, catchment, clamp, initialDrainage, mix, responses, smooth, type Drainage } from './model'
import { descent, entrance, journey, maxExtent, maxSpan, opening, travelling, viewFor, type View, type ViewState } from './view'
import { floorAt, type StepId } from './story'

// Keep only the user's settings while visiting other parts of the city.
// The 901 samples for each run can be reconstructed on return.
type StormBookmark = Pick<Replay, 'second' | 'clearAt' | 'lowAt'> & {
  step: StormStep; acted: boolean; away: boolean; gate?: boolean
}
export type Guide = ViewState & {
  visit:number; trial:number; depth:number; running:boolean; rain:number; away:boolean; gate?:boolean
  initial?:Drainage; hold?:View; replay?:Replay; bookmark?:StormBookmark
}
/** Steady rain at high tide, for the step about the two pumps. */
export const OUTAGE_RAIN = 64
/** Nobody waits a quarter of a minute for a flood. */
const OUTAGE_PACE = 2
export const experiment = (s:StepId):s is StormStep=>s==='storm' || s==='tide'
export function start(step:StepId,visit=0):Guide {
  return {step,visit,acted:false,trial:0,detail:false,depth:0,running:true,rain:step==='tide'?134:step==='outfall'?OUTAGE_RAIN:84,away:false}
}
export const waterAtStart = (step:StepId)=>step==='tide'?initialDrainage(70,15):step==='outfall'?initialDrainage(2,8.4):initialDrainage(44,2.1)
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
  const next = { ...p, acted: !p.acted, detail: false, away: false, gate: false, hold: p.detail ? undefined : p.hold }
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
function target(p:Guide,aspect:number):View {
  const step=watchpoint(p)
  if(step==='metro'&&experiment(p.step))return entrance()
  if(step==='slice'&&!p.detail)return descent(p.depth,aspect)
  return viewFor({...p,step},aspect)
}

/** A single clock drives the wheels, water, train, camera, pump and sound.
 * Timed storm visits share a recording, the pump house integrates live. */
export class Director {
  private p: Guide
  private time=0
  private age=0
  private travel=0
  private aspect=1.6
  private distance=14
  private train=0
  private action=0
  private tide=0
  private blocked=0
  private rain=0
  private cover=0
  private fromCover=0
  private dusk=0
  private cloud=0
  private barrier=0
  private depth=0
  private slow=0
  private from: View
  private leg?: ReturnType<typeof journey>
  private orbit?:View
  water:Drainage
  view:View

  constructor(p:Guide,still:boolean) {
    this.p=p
    this.water=p.replay?measurement(p.replay,p.acted):p.initial??waterAtStart(p.step)
    this.action=p.acted?1:0
    this.depth=p.depth
    this.tide=this.tideFor(p)
    this.blocked=grateBlocked(p)?1:0
    this.rain=this.rainFor(p)
    this.cover=p.step==='street'?1:0
    this.dusk=p.step==='lamp'?1:0
    this.cloud=this.wet(p.step)?1:0
    this.barrier=this.wet(p.step)?responses(this.water).barrier:0
    if(p.step==='metro')this.train=0
    this.orbit=p.hold
    this.from=this.view=p.hold??(p.step==='street'?opening(0,this.aspect,still):target(p,this.aspect))
  }

  private wet(id:StepId){return experiment(id)||id==='outfall'}
  private tideFor(p:Guide){
    if(p.step==='tide')return actionReached(p)?0:1
    return p.step==='storm'||p.step==='outfall'?1:.3
  }
  private rainFor(p:Guide){return p.replay?p.rain/160:this.wet(p.step)?Math.min(1,p.rain/110):0}

  resize(width:number,height:number){
    this.aspect=width/Math.max(1,height)
  }

  private switch(p:Guide,still:boolean) {
    const previous=this.p
    const entered=p.visit!==previous.visit || p.step!==previous.step
    if(entered) {
      this.age=0; this.action=0
      this.water=p.initial??waterAtStart(p.step)
      if(p.step==='metro'||p.step==='lamp')this.train=26
    }
    const move=entered||p.detail!==previous.detail||watchpoint(p)!==watchpoint(previous)
    if(move || (previous.hold && !p.hold)) {
      this.orbit=undefined
      this.travel=0
      this.from=this.view
      this.fromCover=this.cover
      this.leg=still?undefined:journey(this.from,target(p,this.aspect))
    }
    this.p=p
  }

  tick(p:Guide,dt:number,reduced:boolean) {
    if(this.p!==p)this.switch(p,reduced)
    const id=p.step
    const recorded=experiment(id), wet=this.wet(id)
    // A paused recording or depth walk has no traffic clock. The pump
    // experiment, and a storm explicitly played by the visitor, still run.
    const stopped=recorded ? !p.running : id==='slice' ? reduced || !p.running || p.depth>=1
      : reduced && id!=='outfall'
    const motion=stopped?0:dt
    this.time+=motion;this.age+=motion;this.travel+=dt
    const transitioning=this.leg && this.travel<this.leg.seconds && !reduced
    // The feeder opens a branch at a time. Moving the switch again
    // reverses the wave from the exact state visible on the street.
    const end=p.acted?1:0
    this.action=reduced?end:id==='lamp'?clamp(this.action+(end?1:-1)*dt/1.38)
      :follow(this.action,end,dt,id==='pile'?1.5:3.6)
    const sky=(from:number,on:boolean)=>{
      const to=on?1:0
      if(reduced||Math.abs(to-from)<.002)return to
      return follow(from,to,dt,3.38)
    }
    this.dusk=sky(this.dusk,id==='lamp')
    this.cloud=sky(this.cloud,wet)
    this.depth=reduced||Math.abs(this.depth-p.depth)<.0001?p.depth:follow(this.depth,p.depth,dt,7)
    if (p.replay) this.water=measurement(p.replay,p.acted)
    else if(wet && motion>0) {
      this.water=advance(this.water,{
        rain:p.rain,clear:id!=='storm'||p.acted,tide:id==='tide'&&p.acted?0:1,pump:id!=='outfall'||!p.acted,
      },motion*catchment.secondsPerSecond*(id==='outfall'?OUTAGE_PACE:1))
    }
    const response=responses(this.water)
    const rush=id==='metro'?this.action:0
    const live=id==='lamp'?1-this.action:1
    const slow=wet?response.slowdown:id==='lamp'?.86*smooth(.3,1,this.action):0
    this.slow=recorded?slow:follow(this.slow,slow,dt,2.2)
    this.distance+=motion*9.1*(1-.84*this.slow)
    this.train+=motion*(1+.75*rush)
    const frozen=stopped||reduced
    this.rain=frozen?this.rainFor(p):follow(this.rain,this.rainFor(p),dt,2.6)
    const blocked=grateBlocked(p)?1:0, tide=this.tideFor(p)
    this.blocked=frozen?blocked:follow(this.blocked,blocked,dt,6.36)
    this.tide=frozen?tide:follow(this.tide,tide,dt,1.7)
    // Depth already eases the barrier over a 12 mm interval. A second
    // delay here could let the gate drift after a visitor froze the water.
    this.barrier=wet?response.barrier:follow(this.barrier,0,dt,5.1)
    const pump=wet?response.pump:0
    const gravity=wet?clamp((this.water.outletRate-this.water.pumpRate)/catchment.gravity):0
    const shot=id==='street'?opening(this.age,this.aspect,reduced):id==='slice'&&!p.detail?descent(this.depth,this.aspect):target(p,this.aspect)
    this.view=this.orbit??(transitioning && this.leg?travelling(this.from,shot,this.leg,this.travel):shot)
    const openingFrame=id==='street'?1:0
    this.cover=transitioning&&this.leg?mix(this.fromCover,openingFrame,smooth(0,this.leg.seconds,this.travel)):openingFrame
    const f:Frame={
      cover:this.cover,stage:id,watching:watchpoint(p),still:reduced||(stopped&&!transitioning),visit:p.visit,time:this.time,distance:this.distance,train:this.train,action:this.action,
      layer:id==='slice'?floorAt(this.depth).layer:undefined,metres:floorAt(this.depth).metres,
      rain:this.rain,dusk:this.dusk,cloud:this.cloud,pump,gravity,slow:this.slow,tide:this.tide,
      fill:wet?response.fullness:.16,blocked:this.blocked,rise:this.barrier,live,rush,
      sink:id==='pile'?this.action:0,halted:id==='outfall'&&p.acted,
      pond:wet?response.depthMm/1000:0,
      flow:wet?this.water.inletRate/catchment.inlet:0,
      // Cumulative volume advances the ripples without phase jumps as
      // discharge changes. Rewinding restores their phase too.
      inletPhase:wet?this.water.inletTotal/(catchment.inlet*catchment.secondsPerSecond):this.time,
    }
    const moving=!!transitioning||(!this.orbit&&id==='street'&&this.age<11&&!reduced)
    const settling=this.dusk!==(id==='lamp'?1:0)||this.cloud!==(wet?1:0)||(id==='slice'&&this.depth!==p.depth)
    return {f,moving,manual:!!this.orbit,animate:!stopped||moving||settling}
  }

  orbitBy(dx:number,dy:number,factor:number,pan=false) {
    const shot=this.orbit??this.view
    const v:View=[...shot]
    if(pan){
      const span=v[5]
      v[0]=clamp(v[0]-dx*span*Math.cos(v[3]),-62,82)
      v[1]=clamp(v[1]+dy*span,-24,40)
      v[2]=clamp(v[2]+dx*span*Math.sin(v[3]),-36,10)
    }else{
      v[3]=clamp(v[3]-dx*2.32,-1.35,1.35)
      v[4]=clamp(v[4]+dy*1.96,-.05,1.2)
    }
    const zoom=clamp(factor,Math.max(.58/v[5],.53/v[6]),Math.min(maxSpan/v[5],maxExtent/v[6]))
    v[5]*=zoom; v[6]*=zoom
    this.orbit=this.view=v
  }
}
