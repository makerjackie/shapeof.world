import { createDepth, depthSpec, type DepthRun } from './mini/depth'

/** Recompute one supported deletion at a time from a clean text pass.
 * Compare candidates by token ID and routed sets by membership, not rank. */
export function measureEffect(before:DepthRun,after:DepthRun,layer:number,slot:number) {
  const winner=before.choices[0]
  const now=after.choices.find(c=>c.id===winner.id)!
  const distance=after.choices.reduce((s,c)=>s+Math.abs(c.p-before.choices.find(b=>b.id===c.id)!.p),0)/2
  const changed=after.layers.slice(layer+1).filter(l=>
    l.gate.selected.some(id=>!before.layers[l.id].gate.selected.includes(id))).length
  const expert=before.layers[layer].gate.selected[slot]??depthSpec.sharedId
  return {layer,slot,expert,distance,changed,original:winner,p:now.p,top:after.choices[0],
    flipped:after.choices[0].id!==winner.id}
}
export type Effect=ReturnType<typeof measureEffect>
export const perLayer=depthSpec.active+1
export const sweepSize=depthSpec.layers*perLayer
export function* interventions(r:DepthRun) {
  const model=createDepth()
  try {
    const request={lang:r.lang,ids:r.ids,position:r.position,temperature:r.temperature,seed:r.seed}
    const base=model.run(request)
    for(const l of base.layers) {
      for(let slot=0;slot<perLayer;slot++){
        const expert=l.gate.selected[slot]??depthSpec.sharedId
        const after=model.run({...request,mute:{layer:l.id,expert}})
        yield measureEffect(base,after,l.id,slot)
      }
    }
  } finally {model.clear()}
}
