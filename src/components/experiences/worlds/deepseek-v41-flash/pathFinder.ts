import type { NetworkOp } from './mini/network-types'
import type { Pair } from './evidence/operators'
import type { Setup } from './model'
import { operatorAt } from './walker'
import type { Probe } from './wire'

/** These are links to individual computed values, not an attribution score.
 * For a join we follow the selected argument. A second argument may have
 * its own link, e.g. the key in Q·K or an expert's routing factor. */
export interface PathLink {
  label:Pair
  fields:Partial<Setup> & {op:NetworkOp; node:number}
  value:number
}

const anchor: Record<NetworkOp,number>={
  embedding:0, memory:1,
  encQ:2, encK:2, encV:2, encScore:2, encAttention:2, encoder:3,
  decQ:4, decK:4, decV:4, globalK:4, globalV:4, decScore:4, decAttention:4, decoder:5,
  router:6, expert:7, mix:10, head:11, sample:12,
}
export const pointFor=(a:Probe)=>a.net.op==='expert'
  ? Math.max(0,a.net.experts.indexOf(a.net.facts.expert))+7 : anchor[a.net.op]

export function pathLinks(a:Probe, imageSlots:number):PathLink[] {
  const {net,wire:e,source:c}=a
  if (!e || !c) return []
  const links:PathLink[]=[]
  const {op,position,facts:f}=net
  const i=e.i
  const name=c.id
  const value=c.values[i]
  const link=(label:Pair,next:NetworkOp,column:number,row:number,number=value,extra:Partial<Setup>={})=>{
    const base=next===op?{op,edge:-1,gain:1}:operatorAt(next)
    links.push({label,value:number,fields:{...base,...extra,node:column*1000+row,point:extra.point??anchor[next],shown:true}})
  }
  if (net.edges.some(x=>x.to===e.from&&x.j===i)) {
    link(['这个数怎么算出来的？','How was this value made?'],op,e.from,i)
  } else if (op==='head' && i<12) {
    link(['追到 H 的输入','Trace H to its inputs'],'mix',5,i)
  } else if (op==='sample' && name==='logits') {
    link(['查看这个词的读出','Trace this word’s score'],'head',1,i)
  } else if (op==='mix') {
    if(name==='input') link(['回到解码结果','Trace decoder output'],'decoder',3,i)
    else {
      const rank=name==='shared'?2:name==='expert1'?0:1
      link(['追到专家的输出','Trace expert output'],'expert',5,i,value,{tiny:net.experts[rank],channel:i,point:rank+7})
      if (rank!==2) link(['追到路由权重','Trace routing factor'],'router',5,rank,e.weight)
    }
  } else if ((op==='router'||op==='expert') && name==='input') {
    link(['追到解码结果','Trace decoder output'],'decoder',3,i)
  } else if (op==='decoder' || op==='encoder') {
    if(name==='context') link(['追到注意力汇总','Trace attention sum'],op==='decoder'?'decAttention':'encAttention',3,0,value,{channel:i})
    if(name==='input' && op==='decoder') link(['沿残差回编码器','Trace encoder residual'],'encoder',3,i)
    if(name==='input' && op==='encoder') link(['沿残差回记忆门','Trace memory residual'],'memory',5,i)
  } else if ((op==='decScore'||op==='encScore') && name==='query') {
    link(['追到查询 Q','Trace query Q'],op==='encScore'?'encQ':'decQ',2,i)
    link(['追到键 K','Trace key K'],op==='encScore'?'encK':f.global?'globalK':'decK',2,i,e.weight,{keyRow:f.keyPosition})
  } else if (name==='input' && (op.endsWith('Q')||op.endsWith('K')||op.endsWith('V'))) {
    const previous=f.keyPosition
    if(previous>=imageSlots) {
      const pick=previous===position?{}:{pick:previous-imageSlots}
      const suffix=previous!==position?' · #'+previous:''
      if(op.startsWith('enc'))link(['追到记忆门'+suffix,'Trace memory gate'+suffix],'memory',5,i,value,pick)
      else link(['追到编码结果'+suffix,'Trace encoder output'+suffix],'encoder',3,i,value,pick)
    }
  } else if(op==='memory' && name==='embedding') {
    link(['回到词元编号','Trace token embedding'],'embedding',2,i)
  }
  if(op==='encAttention'||op==='decAttention') {
    const row=c.ids?.[i]
    if(row!=null && row>=0){
      const global=!!c.labels?.[i]?.startsWith('G')
      if(name==='scores'){
        link(['追到匹配分数','Trace attention score'],op==='encAttention'?'encScore':'decScore',4,0,value,{keyRow:row,globalKey:global})
      }
      if(name==='attention'){
        link(['追到值 V','Trace value V'],op==='encAttention'?'encV':global?'globalV':'decV',1,f.channel,e.weight,{keyRow:row})
      }
    }
  }
  return links
}
