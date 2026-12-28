import { layers } from '../evidence'
import { matrixRows, type MatrixRow } from '../evidence/matrices'
import { ENTRY, FIRST, HEAD, stations } from '../pathway'
import type { SignalName } from './order'

/** A structural correspondence only. The route of a miniature word never
 * identifies a real routed expert. Public rows stay grouped until the user
 * independently chooses a member of the group. */
export function structuralSite(id:number,name:SignalName,shared:boolean) {
  const l=layers[id]
  const main=FIRST+id
  const bank=FIRST+(l.kv??id)
  const owner=FIRST+(l.index??id)
  const expert=shared?8:7
  function site(unit:number,part:number,filter?:RegExp,add:MatrixRow[]=[]){
    const source=stations(unit)[part]
    const rows=matrixRows(unit,part).filter(row=>!filter||filter.test(row.key)).concat(add)
    return {unit,part,source,rows,count:rows.reduce((n,r)=>n+r.count,0)}
  }
  const none=/^$/
  switch(name){
    case 'entry':return id===0?site(ENTRY,2):site(main,0,none)
    case 'memory':return site(main,0,/\.engram\./)
    case 'prepare':return site(main,1,/(wq_a|q_norm)\./,
      matrixRows(main,0).filter(x=>x.key.endsWith('.attn_norm.weight')))
    case 'query':return site(main,1,/wq_b\./)
    case 'phase':return site(main,1,none)
    case 'local':return site(main,2)
    case 'global':return site(bank,3,/\.compressor\./)
    case 'index':return site(owner,3,/\.indexer\.(wq_b|weights_proj)\./,
      matrixRows(bank,3).filter(x=>/\.indexer\.(wk|k_norm)\./.test(x.key)))
    case 'score':return site(main,4,/attn_sink$/)
    case 'attend':return site(main,4,none)
    case 'project':return site(main,4,/\.wo_[ab]\./)
    case 'carry':return site(main,5,/ffn_norm\./,
      matrixRows(main,0).filter(x=>x.key.includes('hc_attn')))
    case 'router':return site(main,6,/gate\.(weight|bias)$/)
    case 'gate':return site(main,expert,/\.w1\./)
    case 'up':return site(main,expert,/\.w3\./)
    case 'product':return site(main,expert,none)
    case 'down':return site(main,expert,/\.w2\./)
    case 'sum':return site(main,8,none)
    case 'mix':return site(main,5,/hc_ffn/)
    case 'send':return id===39?site(HEAD,1):site(main,8,none)
  }
}
export function signalForPart(layer:number,part:number):SignalName{
  const meta=layers[layer]
  const Ops:SignalName[]=[meta.engram?'memory':'entry','query','local',
    meta.kind==='Local'?'score':meta.kind==='Full'?'global':'index','attend','carry','router','gate','sum']
  return Ops[part]??'entry'
}
