import { measureEffect, perLayer } from '../effects'
import { createDepth, depthExpert, depthSpec, type DepthRun } from '../mini/depth'

export const width=depthSpec.width
export const slots=perLayer*width
export const unitTotal=depthSpec.layers*slots

/** Each test starts at the same intact last token, even if a masked
 * experiment was open. Retain only scalar measurements. The iterator owns
 * its prefix and releases it when a dialog closes or its source changes. */
export function* probeGates(r:DepthRun,layer:number,all=false) {
  const model=createDepth()
  try{
    const request={lang:r.lang,ids:r.ids,position:r.position,temperature:r.temperature,seed:r.seed}
    const base=model.run(request)
    for(let step=0;step<(all?depthSpec.layers:1);step++){
      const id=all?step:layer
      const block=base.layers[id]
      for(let slot=0;slot<perLayer;slot++){
        const expert=block.gate.selected[slot]??depthSpec.sharedId
        const gates=depthExpert(block,expert).silu
        for(let channel=0;channel<width;channel++){
          const result=model.run({...request,mute:{layer:id,expert,channel}})
          yield {...measureEffect(base,result,id,slot),channel,value:gates[channel]}
        }
      }
    }
  }finally{model.clear()}
}
export type Measurement=ReturnType<typeof measureEffect>&{channel:number;value:number}
export function strongest(rows:readonly Measurement[],preferFlip:boolean) {
  return rows.reduce((best:number,i,j)=>{
    const a=rows[best]
    if(preferFlip&&a.flipped!==i.flipped)return i.flipped?j:best
    return i.distance>a.distance?j:best
  },0)
}
