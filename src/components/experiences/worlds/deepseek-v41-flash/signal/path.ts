import type { DepthLens } from '../depth'
import type { Setup } from '../model'
import type { NetworkColumn } from '../mini/network-types'
import { nodeKey, resolveFocus } from '../scene/select'
import { signalMath } from './math'
import { orderFor } from './order'

export function rowName(column:NetworkColumn,i:number){
  return column.labels?.[i]??(column.values.length>1?column.tag+'['+(i+1)+']':column.tag)
}

export function selectSignal(d:DepthLens,s:Setup){
  const a=d.layer.attention
  const order=orderFor(d.layer.id)
  const index=Math.max(0,Math.min(s.signal,order.length-1))
  const name=order[index]
  const bank=name==='index'?a.selection!:null
  const size=bank?bank.positions.length:a.rows.length
  const fallback=bank?Math.max(0,bank.positions.indexOf(bank.selected[0])):
    a.rows.reduce((best,r,i)=>r.weight>a.rows[best].weight?i:best,0)
  const row=s.keyRow>=0&&s.keyRow<size?s.keyRow:fallback
  const key=bank?bank.positions[row]:a.rows[row]?.position
  const here=key==null?'–':(bank?'#':a.rows[row]?.global?'G':'L')+key
  const plot=signalMath(d,name,s.channel,row,s.branchRank)
  const net=plot.frame
  const focus=resolveFocus(net,s.node<0&&s.edge<0?plot.hint:s.node,s.edge)
  const link=net.edges[focus.edge]
  const from=net.columns[link.from],to=net.columns[link.to]
  const x=from.values[link.i],y=to.values[link.j]
  const start=rowName(from,link.i)
  const end=rowName(to,link.j)
  const step=plot.note[focus.edge]
  const pin=Math.floor(focus.node/1000),i=focus.node%1000
  const incoming:number[]=[],outgoing:number[]=[],siblings:number[]=[]
  net.edges.forEach((e,j)=>{
    if(e.to===link.to&&e.j===link.j)siblings.push(j)
    if(e.to===pin&&e.j===i)incoming.push(j)
    if(e.from===pin&&e.i===i)outgoing.push(j)
  })
  const pair=(e:number)=>{
    const h=net.edges[e]
    return {node:nodeKey(h.to,h.j),edge:e}
  }
  const axis=(name==='score'||name==='attend'||bank&&size)?'row':
    ['router','gate','up','product','down','sum'].includes(name)?'branch':'dimension'
  return {order,index,name,net,focus,link,x,y,start,end,step,here,row,size,pin,i,axis,key,
    label:rowName(net.columns[pin],i),value:net.columns[pin].values[i],
    incoming,outgoing,siblings,pair,notes:plot.note}
}
export type Circuit=ReturnType<typeof selectSignal>
