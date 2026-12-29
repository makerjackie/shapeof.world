import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { experiment, start, timed, waterAtStart, type Guide } from './director'
import { catchment, depth, initialDrainage, type Drainage } from './model'
import { floors, ids, story, type StepId } from './story'
import { maxExtent, maxSpan, type View } from './view'

/** Steps that earlier versions had. Links to them land on the part of the
 * city that tells the same thing now. */
const moved:Record<string,StepId>={
  inlet:'storm',source:'tap',sewer:'tap',generator:'lamp',furnace:'lamp',cooling:'slice',gas:'slice',fiber:'slice',waste:'return',
}

export function restore(link:Record<string,string>) {
  const wanted=readOption(link,'step',[...ids,...Object.keys(moved)],'street')
  const step=moved[wanted]??(wanted as StepId)
  let p=start(step)
  if(story[step].after) {
    p.acted=readBoolean(link,'act',false)
    if(p.acted)p.trial=1
  }
  p.detail=readBoolean(link,'detail',false)
  // Old gas and fibre links pointed directly at the corresponding pipe.
  const layer = floors.findIndex(f => f.layer === wanted)
  const initialDepth = step === 'slice' && layer >= 0 ? layer / (floors.length - 1) : 0
  p.depth=readNumber(link,'down',initialDepth,{min:0,max:1})
  if(initialDepth || Object.hasOwn(link,'down'))p.running=false
  if(experiment(step)) {
    p.gate=readBoolean(link,'gate',false)
    p.away=!p.gate&&readBoolean(link,'away',false)
    const hasTime=Object.hasOwn(link,'t')
    const free=!hasTime && ['rain','run','d','well','pump','qp','qi','qg'].some(key=>Object.hasOwn(link,key))
    if (free) {
      p.rain=readNumber(link,'rain',p.rain,{min:0,max:160})
      p.running=readBoolean(link,'run',true)
      const source=waterAtStart(step)
      p.initial=initialDrainage(readNumber(link,'d',depth(source)*1000,{min:0,max:catchment.kerb*1000}),
        readNumber(link,'well',source.well,{min:0,max:catchment.wetWell}))
      if(p.initial.well>catchment.pumpOff && p.initial.well<catchment.pumpOn)p.initial.pumping=readBoolean(link,'pump',false)
      // A paused scene has no next integration step. Preserve its last measured
      // flow rates separately from the latch that controls the next pump cycle.
      const s=p.initial
      s.pumpRate=readNumber(link,'qp',s.pumping?catchment.pump:0,{min:0,max:catchment.pump})
      s.inletRate=readNumber(link,'qi',0,{min:0,max:catchment.inlet})
      s.outletRate=s.pumpRate+readNumber(link,'qg',0,{min:0,max:catchment.gravity})
    } else {
      const mark=(key:string)=>{
        const value=readNumber(link,key,NaN,{min:0,max:STORM_SECONDS-1})
        return Number.isFinite(value)?value:undefined
      }
      // A bare experiment link starts the rain. A shared time stays still.
      p.running=!hasTime
      p=timed(p,readNumber(link,'t',0,{min:0,max:STORM_SECONDS}),
        mark('c')??(step==='storm' && p.acted?0:undefined),
        mark('l')??(step==='tide' && p.acted?0:undefined))
    }
  }
  const ranges=[[-121,124],[-24,54],[-36,10],[-1.489,1.489],[-.119,1.315],[.58,maxSpan],[.53,maxExtent]]
  const v=ranges.map(([min,max],i)=>readNumber(link,'v'+i,NaN,{min,max}))
  // Cameras saved before the block was cut open looked at other places.
  const old=Object.hasOwn(link,'lift')||wanted!==step||(!experiment(step)&&!Object.hasOwn(link,'cut'))
  if(!old&&v.every(Number.isFinite))p.hold=v as View
  return p
}
export function describe(p:Guide,water:Drainage):ShareState {
  const state:ShareState={step:p.step}
  if(p.acted)state.act=true
  if(p.detail)state.detail=true
  if(p.step==='slice')state.down=Math.round(p.depth*1000)/1000
  if(p.hold){
    state.cut=1
    p.hold.forEach((value,i)=>{state['v'+i]=value})
  }
  if(experiment(p.step)){
    if(p.gate)state.gate=true
    if (p.replay) {
      const { second, clearAt, lowAt }=p.replay
      state.t=second
      if (clearAt!==undefined) state.c=clearAt
      if (lowAt!==undefined) state.l=lowAt
      if (p.away) state.away=true
      return state
    }
    Object.assign(state,{
      rain:p.rain,run:p.running,away:p.away,d:depth(water)*1000,well:water.well,pump:water.pumping,
      qi:water.inletRate,qp:water.pumpRate,qg:Math.max(0,water.outletRate-water.pumpRate),
    })
  }
  return state
}
