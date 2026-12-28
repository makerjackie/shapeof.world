import type { NetworkColumn,NetworkEdge,NetworkFrame } from '../mini/network-types'
import type { DepthMatrix } from '../mini/depth'
import { depthSpec } from '../mini/depth'
import { rotation } from '../evidence/operations'
import type { Vector } from '../mini/numeric'

/** A rendering contract only. No miniature-layer index or parameter count is
 * borrowed from the separate one-encoder, one-decoder network. */
export type DrawFrame=Pick<NetworkFrame,'columns'|'edges'|'facts'> & {op:string}
type Kind=NetworkEdge['kind']
type Unit=NetworkColumn['unit']
type Caption={labels?:readonly string[];active?:readonly boolean[]}
export const sum=(v:Vector)=>v.reduce((s,x)=>s+x,0)
export const ms=(m:DepthMatrix,k:number)=>m.map(row=>row[k])

/** All numeric links store an exact multiplicand and product. 'selector'
 * and 'activation' show a mapped result instead of claiming additivity. */
export class Plot {
  readonly columns:NetworkColumn[]=[]
  readonly edges:NetworkEdge[]=[]
  readonly note:Record<number,string>={}
  muted=false
  hint=-1
  get frame():DrawFrame {
    return {op:'signal',columns:this.columns,edges:this.edges,facts:{muted:Number(this.muted)}}
  }
  col(tag:string,values:Vector,unit:Unit='value',meta:Caption={}) {
    const id='v'+this.columns.length
    this.columns.push({id,tag,values,unit,...meta})
    return this.columns.length-1
  }
  values(index:number){return this.columns[index].values}
  // The default target may be an internal node, e.g. a mixing step.
  see(to:number,j:number){ this.hint=1000*to+j }
  join(from:number,i:number,to:number,j:number,weight:number,kind:Kind='scale') {
    const term=this.values(from)[i]*weight
    this.edges.push({from,i,to,j,kind,weight,term})
  }
  map(from:number,to:number,name:string,kind:'activation'|'selector'='activation') {
    this.values(to).forEach((term,i)=>{
      this.note[this.edges.length]=name
      this.edges.push({from,i:this.values(from).length===1?0:i,to,j:i,kind,weight:1,term})
    })
  }
  diag(from:number,to:number,w:number|Vector=1,kind:Kind='scale'){
    this.values(to).forEach((_,j)=>this.join(from,j,to,j,typeof w==='number'?w:w[j],kind))
  }
  dense(from:number,to:number,w:DepthMatrix,kind:Kind='fixed'){
    w.forEach((row,j)=>row.forEach((v,i)=>this.join(from,i,to,j,v,kind)))
  }
  reduce(from:number,to:number,weights?:Vector) {
    this.values(from).forEach((_,i)=>this.join(from,i,to,0,weights?.[i]??1,weights?'scale':'residual'))
  }
  rotate(from:number,to:number,layer:number,position:number,inverse=false){
    const dim=this.values(from).length
    const head=dim-6
    for(let i=0;i<head;i++)this.join(from,i,to,i,1)
    for(let k=0;k<3;k++){
      const i=head+2*k
      const {cos,sin}=rotation(layer,position,depthSpec.rotaryPairs[k])
      const b=inverse?-sin:sin
      this.join(from,i,to,i,cos)
      this.join(from,i+1,to,i,-b)
      this.join(from,i+1,to,i+1,cos)
      this.join(from,i,to,i+1,b)
    }
  }
}
