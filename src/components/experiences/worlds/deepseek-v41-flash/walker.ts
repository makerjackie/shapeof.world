import { useEffect } from 'react'
import { locateOutline, outline, visitOutline, locateStep, orderFor, selectStep, tourLength, visitStep } from './signal/order'
import { networkOps, type NetworkOp } from './mini/network-types'
import type { Setup } from './model'
import { DRAW, ENTRY, machineIndex, nextUnit, stations, unitAt } from './pathway'

export function operatorAt(op:NetworkOp) {
  return { op, ablate:-2, gain:1, node:-1, edge:-1, tiny:-1, globalKey:false, keyRow:-1 }
}

/** Each sweep walks one real path, never the optional drafting branch.
 * A visitor can pause, jump, inspect, undo or leave at any point. */
export function walk(s:Setup, restart=false):Setup | null {
  const next = { ...s, shown:true }
  const index = machineIndex(s)
  switch(s.at) {
    case 'machine':
      if(s.depth===4){
        if(s.tour===3){
          const frame=restart?0:locateOutline(s.layer,s.signal)+1
          return frame<outline.length?{...next,...visitOutline(frame)}:{...next,depth:3,outputRow:-1}
        }
        if(s.tour){
          const address=restart?0:locateStep(s.layer,s.signal)+1
          return address<tourLength ? {...next,...visitStep(address)}:{...next,depth:3}
        }
        const index=restart?0:s.signal+1
        return index<orderFor(s.layer).length ? {...next,...selectStep(index)} : null
      }
      if (s.depth) {
        if (!restart && s.depth===3) return null
        if (!restart && s.layer===39) return {...next,depth:3,channel:0}
        return {...next,depth:restart?1:s.depth,layer:restart?0:s.layer+1,unit:-1,part:0}
      }
      if (!restart && index>=DRAW) return null
      return { ...next, ...unitAt(restart?ENTRY:nextUnit(index,s.image)), part:0 }
    case 'board':
      if (!restart && s.part>=stations(index).length-1) return null
      return { ...next, part:restart?0:s.part+1 }
    case 'flow':
      if (!restart && s.point>=12) return null
      return { ...next, point:restart?0:s.point+1 }
    case 'neurons': {
      const op = networkOps[restart ? 0 : networkOps.indexOf(s.op)+1]
      return op ? { ...next,...operatorAt(op) } : null
    }
    default: return null
  }
}

export function useWalk(s:Setup, running:boolean, advance:(state:Setup|null)=>void) {
  useEffect(()=>{
    if (!running) return
    const unit = machineIndex(s)
    const hold = s.at==='machine' && s.depth ?
      s.depth===4?(s.tour===2?540:s.tour===3?4550:3050):s.depth===3?1750:[0,1,2,8,14,19,20,24,28,32,36,39,s.against].includes(s.layer)?1160:445
      : s.at==='neurons' || s.at==='board' ? 2550 : s.at==='flow' ? 1830 :
      [0,1,2,4,5,11,17,23,27,31,35,39,42,43,44].includes(unit) ? 1500 : 440
    let timer = 0
    const resume = () => {
      window.clearTimeout(timer)
      if (!document.hidden) timer=window.setTimeout(()=>advance(walk(s)),hold)
    }
    resume()
    document.addEventListener('visibilitychange',resume)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange',resume)
    }
  },[s,running,advance])
}
