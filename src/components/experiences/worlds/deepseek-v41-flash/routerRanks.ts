import { depthRoute, type DepthLayer } from './mini/depth'

function ranking(layer:DepthLayer) {
  const {scores,bias}=layer.gate
  const corrected=scores.map((v,i)=>v+bias[i])
  const order=corrected.map((_,i)=>i).sort((i,j)=>corrected[j]-corrected[i]||i-j)
  const place=Array<number>(order.length)
  order.forEach((id,i)=>{place[id]=i+1})
  const boundary=corrected[order[5]]
  return {place,order,corrected,boundary}
}

/** Reconstruct the ranking, never recompute the expert selection or pair
 * an incoming expert with a particular outgoing one. Only the union of
 * the two selected sets is drawn. The rank labels always refer to all 384. */
export function routeCrossing(before:DepthLayer,after:DepthLayer) {
  if(before.id!==after.id)throw new Error('Compare two runs at the same layer')
  const a=ranking(before),b=ranking(after)
  const ids=[...new Set([...before.gate.selected,...after.gate.selected])]
  const left=[...ids].sort((i,j)=>a.place[i]-a.place[j])
  const right=[...ids].sort((i,j)=>b.place[i]-b.place[j])
  const lines=ids.map(id=>({
    id,from:left.indexOf(id),to:right.indexOf(id),
    start:a.place[id],end:b.place[id],
    motion:a.place[id]>6?'in':b.place[id]>6?'out':'stay',
  }))
  function inspect(id:number) {
    const prior=depthRoute(before,id),now=depthRoute(after,id)
    const change=after.expertInput.map((x,i)=>x-before.expertInput[i])
    const terms=now.row.map((w,i)=>change[i]*w)
    const sum=terms.reduce((a,b)=>a+b,0)
    return {id,prior,now,change,terms,sum}
  }
  return {a,b,left,right,lines,inspect}
}
