/** Only the stages in this layer are visited. L0–1 have no global bank.
 * A memory block exists at L1 and L14, and a global write only at Full.
 * Index frames at Reuse display the original selection, not a second pass. */
import { layers } from '../evidence'

export const signalOrder=[
  'entry','memory','prepare','query','phase','local','global','index','score','attend','project',
  'carry','router','gate','up','product','down','sum','mix','send',
] as const
export type SignalName=typeof signalOrder[number]
export function orderFor(layer:number) {
  const {engram,kind}=layers[layer]
  return signalOrder.filter(name=>name==='memory'?engram:name==='global'?kind==='Full':
    name==='index'?kind!=='Local':true)
}
export const selectStep=(signal:number)=>({ signal,node:-1,edge:-1,keyRow:-1,shown:true })
export function zoomTo(layer:number,name:SignalName='entry') {
  return { depth:4 as const, ...selectStep(Math.max(0,orderFor(layer).indexOf(name))) }
}

/** A linear address for inspection only. Parallel branches are not timed
 * and reading an inherited index does not insert another computation. */
export const addresses=layers.flatMap(({id:layer})=>
  orderFor(layer).map((name,signal)=>({name,layer,signal})))
export const tourLength=addresses.length
export function locateStep(layer:number,signal:number){
  return addresses.findIndex(v=>v.layer===layer&&v.signal===signal)
}
export function visitStep(i:number){
  const {layer,signal}=addresses[Math.max(0,Math.min(Math.round(i),tourLength-1))]
  return {depth:4 as const,layer,...selectStep(signal)}
}

// An opt-in reading path through one complete Full layer plus the first
// example of each shared-memory handoff. Every stop is also an address
// on the complete path. Skipped frames do not skip forward computation.
export const outline=addresses.filter(({layer,name})=>layer===2||
  (layer===0&&name==='entry') || (layer===1&&name==='memory') ||
  (layer===3&&name==='index') || (layer===19&&name==='send') ||
  (layer===20&&name==='global') || (layer===24&&name==='index') ||
  (layer===39&&name==='send'))
export const locateOutline=(layer:number,signal:number)=>
  outline.findIndex(v=>v.layer===layer && v.signal===signal)
export function visitOutline(i:number){
  const {layer,signal,name}=outline[Math.max(0,Math.min(Math.round(i),outline.length-1))]
  return {depth:4 as const,tour:3 as const,layer,...selectStep(signal),
    // Q7 is the first coordinate that actually rotates in this experiment.
    ...(name==='phase'?{node:1006,channel:6}:{})}
}
