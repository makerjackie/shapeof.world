import { depthSpec, type DepthLayer } from '../mini/depth'
import { rotate } from '../mini/depth/attention'
import { dot } from '../mini/numeric'

/** An isolated RoPE experiment, *after* projecting a real miniature query
 * and a visible local key. Rotate both further, or advance only the query.
 * Never insert tokens or change the cache, selection, mask or softmax. */
export function relativePhase(l:DepthLayer,row:number,common:number,extra:number) {
  const a=l.attention
  if(!Number.isInteger(row)||row<0||row>=a.localCount)throw new RangeError('only visible local keys')
  if(![common,extra].every(Number.isInteger)||common<0||common>48||extra<0||extra>16)
    throw new RangeError('phase offset')
  const key=a.rows[row]
  const query=rotate(a.q,l.id,common+extra)
  const memory=rotate(key.kv,l.id,common)
  const terms=query.map((q,i)=>q*memory[i])
  const score=dot(query,memory)/Math.sqrt(depthSpec.width)
  const path=Array.from({length:17},(_,i)=>
    dot(rotate(a.q,l.id,i),key.kv)/Math.sqrt(depthSpec.width))
  const start=l.position-key.position
  return {key,query,memory,terms,score,path,start,distance:start+extra,
    qPosition:l.position+common+extra,kPosition:key.position+common}
}
