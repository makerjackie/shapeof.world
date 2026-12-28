import { vocabulary } from './mini'
import type { DepthRun } from './mini/depth'

/** Exact additive decomposition of the change in a pairwise *logit* gap.
 * Both runs use the same six-row, bias-free head. B is the highest-scoring
 * alternative to the reference leader A in the current run. No refitting,
 * temperature, post-hoc normalization or causal claim about earlier layers. */
export function compareLeaders(before:DepthRun, current:DepthRun) {
  const a0=before.choices[0]
  const b1=current.choices.find(c=>c.id!==a0.id)!
  const b0=before.choices.find(c=>c.id===b1.id)!
  const a1=current.choices.find(c=>c.id===a0.id)!
  const a=vocabulary[current.lang].findIndex(row=>row.id===a0.id)
  const b=vocabulary[current.lang].findIndex(row=>row.id===b1.id)
  const state=current.hidden.map((h,i)=>h-before.hidden[i])
  const weights=current.readout[b].map((w,i)=>w-current.readout[a][i])
  const terms=state.map((x,i)=>x*weights[i])
  const shift=terms.reduce((sum,x)=>sum+x,0)
  const positive=terms.reduce((sum,x)=>sum+Math.max(0,x),0)
  const negative=terms.reduce((sum,x)=>sum+Math.min(0,x),0)
  const start=b0.logit-a0.logit
  const end=b1.logit-a1.logit
  const strongest=terms.map(Math.abs).indexOf(Math.max(...terms.map(Math.abs)))
  return {a0,b0,a1,b1,a,b,start,end,shift,positive,negative,state,weights,terms,strongest}
}

export type LeaderGap=ReturnType<typeof compareLeaders>

/** A set comparison avoids assigning a fictitious pairing between departing
 * and arriving experts. A mere permutation does not count as a replacement. */
export function firstReroute(before:DepthRun,current:DepthRun) {
  for(const layer of current.layers){
    const {id,gate:{selected}}=layer
    const earlier=before.layers[id].gate.selected
    const incoming=selected.filter(x=>!earlier.includes(x))
    if(incoming.length){
      const outgoing=earlier.filter(x=>!selected.includes(x))
      return {id,incoming,outgoing,slot:selected.indexOf(incoming[0])}
    }
  }
  return null
}

export const signedGap=(x:number,precision=4)=>{
  if(x===0)return '0'
  const value=Math.abs(x)
  return (x>0?'+':'−')+(value<10**-precision?value.toExponential(1):value.toFixed(precision))
}
