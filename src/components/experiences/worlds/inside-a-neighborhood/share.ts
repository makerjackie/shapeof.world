import { detailDuration } from './details'
import { Journey, liftDuration } from './journey'
import { appliances, BATTERY_SECONDS, bound, circuits, GENERATOR_DELAY, phones, probeAt, taps, STORM_SECONDS, SUMP_L, TOTAL_BATH, type Dynamic, type Options } from './model'
import { order, samples, type StepId } from './tour'
import { names, type Track } from './routes'
import type { P,Place } from './plan'
import { spots } from './garden-replay'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'

const locations:Place[]=['flat','tower','core','garage','drive','site','footing','sample']
const knobs=['grid','emergencySet','zone','plug','sockets','fiber','ont','radio','local'] as const
const round=(v:number)=>Math.round(v*1000)/1000
const pack=(...values:number[])=>values.map(round).join('_')
// Quantising a value just below a cut-off must not flip a switch on restore.
const below=(v:number,end:number)=>v<end&&round(v)>=end?end-.0001:round(v)
const positive=(v:number)=>v>0&&round(v)===0 ? .0001 : round(v)
const elapsed=(v:number)=>Math.floor(v*1000)/1000
function waterState(d:Dynamic){
  // At the highest outlet even a millilitre can decide whether the remaining
  // pressure is enough. Keep the vessel's exact volume in the existing slot.
  const parts=[below(d.bathL,TOTAL_BATH),below(d.hot,60),round(d.pond),positive(d.seal),
    d.reserve,below(d.cistern,6),positive(d.flush),round(d.trapBase)]
  const value=parts.join('_')
  if(value.length<=64)return value
  // Leave room for all the other readings under the share format's limit.
  parts[4]=d.reserve>0?Math.max(1e-7,+d.reserve.toFixed(6)):0
  return parts.join('_')
}
const precise=(p:P)=>p.map(x=>Math.round(x*1e5)/1e5).join('_')
const flags=(values:unknown[])=>values.reduce<number>((sum,value,i)=>sum+Number(!!value)*2**i,0)
const yes=(n:number,i:number)=>!!(n&(1<<i))
const point=(source:string|undefined,max=500):P|undefined=>{
  if(!source)return
  const parts=source.split('_').map(Number)
  if(parts.length!==3 || parts.some(n=>!Number.isFinite(n)||Math.abs(n)>max))return
  return parts as P
}
const vec=(key:string|undefined,ranges:number[],fallback:number[])=>{
  const parts=key?.split('_').map(Number)
  return fallback.map((v,i)=>parts&&Number.isFinite(parts[i])?bound(parts[i],0,ranges[i]):v)
}
const id=(s:string|undefined)=>s&&/^[a-zA-Z][a-zA-Z0-9-]{0,26}$/.test(s)&&!(s in Object.prototype)&&s!=='prototype'?s:''
export function save(j:Journey):ShareState{
  if(j.trial)return {step:'storm',t:j.d.rain.duration,soil:j.trial.soil,spot:j.trial.spot,hold:+j.paused}
  const {o,d,pose}=j
  const settings=flags([...knobs.map(k=>o[k]),...appliances.map(k=>o.on[k]),...taps.map(k=>o.open[k]),o.valveClosed,o.alarmSignal,o.heatedHead])
  const mode=flags([j.shown,j.playing,j.paused,j.glass,j.detached,j.traceOnly,j.xrayOverride!==undefined,j.xrayOverride,!!j.saved,j.waitingForPump])
  const r=d.rain
  const state:ShareState={
    step:j.step, floor:o.floor, state:mode, mask:j.mask, cfg:settings, p:j.track?String(j.progress):j.progress,
    env:pack(o.head,o.demand,o.reserve,o.clog,o.evs,o.rain,o.drain,o.porous,o.pumps,o.furniture,o.areaRatio,o.currentRatio),
    net:[o.router,o.phone,o.wall,+o.fillOpenings,...(o.probe?[o.probe[0],o.probe[2]]:[])].join('_'),
    open:pack(j.night,j.corner,j.roof,j.explode,j.peel,j.rise,j.cut,j.speed,j.drive),
    water:waterState(d),
    elec:[round(d.kwh*1000),flags(circuits.map(k=>d.trip[k])),round(d.blackout),elapsed(Math.min(100,d.restart)),
      round(d.heat.bath),round(d.heat.kitchen),round(d.heat.main),positive(d.battery),elapsed(d.startup)].join('_'),
    wx:[round(r.street),round(r.sump),round(r.bay),+r.pumpOn,below(r.duration,STORM_SECONDS),round(r.outer),['','street','bay'].indexOf(r.first)].join('_'),
    totals:pack(r.soil,r.pipe,r.lifted,d.used,d.waste,j.bathInitial),
    tools:[j.measure,j.scaleTool,j.sample,j.cutAxis].join('_'),
  }
  if(j.measure==='ruler'&&j.ruler.length)state.tape=pack(...j.ruler.flat())
  if(j.location)state.place=j.location
  if(j.detail)state.detail=j.detail
  if(j.focus)state.focus=j.focus
  if(j.selected)state.part=j.selected
  if(j.picked)state.pick=pack(...j.picked)
  if(j.samplePoint&&j.activePlace==='sample')state.patch=pack(...j.samplePoint)
  if(j.track)state.path=j.track
  if(j.traceId&&!j.track)state.link=j.traceId
  if(pose && j.detached) {
    state.eye=precise(pose.eye)
    state.aim=precise(pose.target)
    state.lens=round(pose.fov)
  }
  return state
}

export function restore(source:Record<string,string>,step=readOption<StepId>(source,'step',order,'home')){
  const j=new Journey()
  if(!source.step)return j
  // Legacy snapshots carry the full free experiment, including stored water.
  if(step==='storm' && source.t!==undefined && source.state===undefined){
    j.setTrial({
      t:readNumber(source,'t',0,{min:0,max:STORM_SECONDS}),
      soil:readBoolean(source,'soil',false)?1:0,
      spot:readOption(source,'spot',spots,'ramp'),
      hold:readBoolean(source,'hold',true),
    })
    return j
  }
  j.enter(step)
  const {o,d}=j
  const numeric=(k:string,min:number,max:number,def:number)=>readNumber(source,k,def,{min,max})
  o.floor=step==='evening'?12:Math.round(numeric('floor',1,24,12))
  if(step==='lift')j.timeline=liftDuration(o.floor)
  const flag=numeric('state',0,1023,-1),cfg=numeric('cfg',0,2**28-1,-1)
  if(cfg>=0){
    knobs.forEach((k,i)=>{o[k]=yes(cfg,i)})
    appliances.forEach((k,i)=>{o.on[k]=yes(cfg,i+knobs.length)})
    taps.forEach((k,i)=>{o.open[k]=yes(cfg,i+knobs.length+appliances.length)})
    const extra=knobs.length+appliances.length+taps.length
    o.valveClosed=yes(cfg,extra)
    o.alarmSignal=yes(cfg,extra+1);o.heatedHead=yes(cfg,extra+2)
  }
  ;[o.head,o.demand,o.reserve,o.clog,o.evs,o.rain,o.drain,o.porous,o.pumps,o.furniture,o.areaRatio,o.currentRatio]=vec(source.env,[450,2,160,1,24,200,1.5,1,2,500,2.5,2],[o.head,o.demand,o.reserve,o.clog,o.evs,o.rain,o.drain,o.porous,o.pumps,o.furniture,o.areaRatio,o.currentRatio])
  o.areaRatio=bound(o.areaRatio,.5,2.5)
  o.evs=Math.round(o.evs);o.pumps=Math.round(o.pumps)
  const [router,phone,wall,fill,px,pz]=(source.net??'').split('_')
  if(['living','entry','study'].includes(router))o.router=router as Options['router']
  if(Object.hasOwn(phones,phone))o.phone=phone
  o.fillOpenings=fill==='1'
  if(px&&pz)o.probe=probeAt(Number(px),Number(pz))
  if(['light','brick','concrete'].includes(wall))o.wall=wall as Options['wall']
  const [measure,tool,sample,axis]=(source.tools??'').split('_')
  if(['height','floor','wall','area','ruler'].includes(measure))j.measure=measure as Journey['measure']
  if(['explode','roof','peel'].includes(tool))j.scaleTool=tool as Journey['scaleTool']
  if(samples.includes(sample as Journey['sample']))j.sample=sample as Journey['sample']
  if(['x','y','z'].includes(axis))j.cutAxis=axis as Journey['cutAxis']
  j.rebuild()
  if(flag>=0&&yes(flag,8))j.remember()
  if(source.path&&names.includes(source.path as Track))j.startRide(source.path as Track)
  if(flag>=0){j.shown=yes(flag,0);j.playing=yes(flag,1);j.paused=yes(flag,2);j.glass=yes(flag,3);j.detached=yes(flag,4);j.traceOnly=yes(flag,5)}
  if(flag>=0) {
    j.homeUnfold=false
    if(yes(flag,6))j.xrayOverride=yes(flag,7)
  }
  j.mask=Math.floor(numeric('mask',0,127,j.mask))
  j.location=readOption<Place|''>(source,'place',[...locations,''],j.location)
  if(source.focus)j.focus=id(source.focus)
  if(source.detail)j.detail=id(source.detail)
  j.selected=id(source.part)
  if(j.selected)j.panel='info'
  j.picked=point(source.pick)
  if(j.measure==='ruler'&&source.tape){
    const coords=source.tape.split('_')
    for(let i=0;i<Math.min(coords.length,6);i+=3){
      const p=point(coords.slice(i,i+3).join('_'))
      if(p)j.ruler.push(p)
    }
  }
  j.samplePoint=point(source.patch)
  if(j.location==='sample')j.timeline=3.4
  else if(j.saved&&!j.track)j.timeline=detailDuration(j.focus)
  j.progress=numeric('p',0,1,j.progress)
  if(source.p&&!source.state){j.playing=false;j.syncTimeline()}
  ;[j.night,j.corner,j.roof,j.explode,j.peel,j.rise,j.cut,j.speed,j.drive]=vec(source.open,[1,1,1,1,1,1,1,4,1],[j.night,j.corner,j.roof,j.explode,j.peel,j.rise,j.cut,1,j.drive])
  j.speed=bound(j.speed,.25,4)
  ;[d.bathL,d.hot,d.pond,d.seal,d.reserve,d.cistern,d.flush,d.trapBase]=vec(source.water,[180,60,1e5,1,160,6,6,.514],[d.bathL,d.hot,d.pond,d.seal,d.reserve,d.cistern,d.flush,.514])
  const [wh,trips,blackout,restart,a,b,c,battery,startup]=vec(source.elec,[1e9,127,1e7,1e7,1,1,1,BATTERY_SECONDS,GENERATOR_DELAY],[0,0,0,100,0,0,0,BATTERY_SECONDS,0])
  Object.assign(d,{kwh:source.totals?wh/1000:wh,blackout,restart,battery,startup:o.grid||!o.emergencySet?0:Math.min(blackout,startup)})
  circuits.forEach((k,i)=>{d.trip[k]=+yes(trips,i)})
  d.heat.bath=a;d.heat.kitchen=b;d.heat.main=c
  const [street,sump,bay,on,elapsed,outer,first]=vec(source.wx,[1e8,SUMP_L,1e8,1,STORM_SECONDS,1e9,2],[0,0,0,0,0,0,0])
  const [soil,pipe,lifted,used,waste,start]=vec(source.totals,[1e9,1e9,1e9,1e9,1e9,180],[0,0,0,0,0,j.step==='plug'?180:d.bathL])
  Object.assign(d.rain,{street,sump,bay,pumpOn:!!on,duration:elapsed,outer,first:['','street','bay'][Math.floor(first)],soil,pipe,lifted,
    fall:street+sump+bay+soil+pipe+lifted+outer})
  d.used=used;d.waste=waste
  j.bathInitial=start
  if(flag>=0&&yes(flag,9))j.liftBaseline=lifted
  const eye=point(source.eye,1000),target=point(source.aim)
  if(eye&&target&&Math.hypot(...eye.map((v,i)=>v-target[i]))>.055){
    j.restorePose={eye,target,fov:numeric('lens',20,90,35)}; j.detached=flag<0||yes(flag,4)
    // A snapshot of a guided camera can start at the saved eye but should
    // keep following its passenger or tracer as soon as playback resumes.
    if(!j.detached&&j.playing)j.restorePose=undefined
  }
  j.read(false)
  const [from,to]=(source.link??'').split('-')
  if(!j.track&&from&&to&&j.layout.lines.some(l=>l.from===from&&l.to===to||l.from===to&&l.to===from))j.traceId=from+'-'+to
  return j
}
