import { useEffect, useMemo, useState } from 'react'
import type { DepthGraph, Lang, TraceRecord } from './contract'
import { compareLeaders, firstReroute } from './margin'
import { examples } from './evidence'
import { vocabulary } from './mini'
import { createDepth, depthExpert, depthSpec, warmDepth, type DepthLayer, type DepthRun } from './mini/depth'
import { difference, textInput, type Setup } from './model'

export const expertName=(id:number)=>id===depthSpec.sharedId?'S':'#'+id
const branchAt=(l:DepthLayer,slot:number)=>l.gate.selected[slot]??depthSpec.sharedId

/** The same engine holds a baseline prefix and a counterfactual for just the
 * query token. The second sentence gets an independent cache. */
export function createSweep() {
  const model=createDepth(), alternate=createDepth()
  function evaluate(s:Setup,lang:Lang) {
    const {ids,selected,end,cut}=textInput(s,lang)
    const request={lang,ids,position:selected,temperature:s.temp,seed:s.seed}
    const original=model.run(request)
    const canCompare=selected===end && !s.tail.length
    const other=s.against===-1 && canCompare
    const cutLayer=s.against>=0?s.against:-1
    const before=!other ? original : alternate.run({
      lang, temperature:s.temp, seed:s.seed,
      ids:cut?examples[lang][1-s.scene].ids.slice(-end-1):examples[lang][1-s.scene].ids,
    })
    const current=cutLayer<0 ? original : model.run({...request,mute:{
      layer:cutLayer,expert:branchAt(original.layers[cutLayer],s.dropRank),
      ...(s.ablate>=0?{channel:s.ablate}:{}),
    }})
    const outputs=current.layers.map(l=>l.output)
    const different=other || cutLayer>=0
    const differences=different?outputs.map((x,l)=>x.map((v,i)=>v-before.layers[l].output[i])):undefined
    const deltas=outputs.map((x,l)=>difference(x,before.layers[l].output))
    const switches=current.layers.map((l,i)=>l.gate.selected.filter(id=>!before.layers[i].gate.selected.includes(id)).length)
    const peak=deltas.indexOf(Math.max(...deltas))
    const changed=switches.filter(n=>n>0).length
    const head=vocabulary[lang].map(({id},j)=>({
      candidate:current.choices.find(c=>c.id===id)!, terms:current.terms[j],
    }))
    // During an intervention the original winner stays under observation even
    // when another candidate overtakes it. The visitor may select any other row.
    const target=(cutLayer>=0?before:current).choices[0].id
    const gap=different?compareLeaders(before,current):null
    const first=different?firstReroute(before,current):null
    return {current,before,gap,first,other,canCompare,different,cutLayer,outputs,differences,deltas,switches,changed,peak,head,target}
  }
  function clear(){ model.clear();alternate.clear() }
  return {evaluate,clear}
}

export type Sweep = ReturnType<ReturnType<typeof createSweep>['evaluate']>

export function depthView(comparison:Sweep,s:Setup) {
  const {current,before,outputs,differences,cutLayer,head,target}=comparison
  const layer=current.layers[s.layer]
  const branches=layer.gate.selected.map((id,i)=>({id,weight:layer.gate.weights[i],contribution:layer.contributions[i]}))
  branches.push({id:depthSpec.sharedId,weight:1,contribution:layer.shared})
  const expert=branchAt(layer,s.branchRank)
  const index=s.outputRow<0?head.findIndex(t=>t.candidate.id===target):s.outputRow
  const winner=head[index].candidate
  const initial=before.choices.find(t=>t.id===winner.id)!
  const graph:DepthGraph={
    view:s.depth===4?2:s.depth||1,outputs,differences,cut:cutLayer,muted:current.muted?.channel===undefined?(current.muted?.expert??-1):-1,
    input:layer.input,afterAttention:layer.afterAttention,expertInput:layer.expertInput,
    comparison:s.depth===3 && s.margin ? comparison.gap??undefined : undefined,
    branches,expert,hidden:current.hidden,head,target:winner.id,channel:s.channel,
  }
  return {...comparison,graph,layer,index,winner,initial,branch:branches[s.branchRank],
    projection:depthExpert(layer,expert)}
}
export type DepthLens=ReturnType<typeof depthView>

export function useDepth(s:Setup,lang:Lang) {
  const [engine]=useState(createSweep)
  const active=s.at==='machine' && !!s.depth
  const warm=s.at==='machine' && !active
  useEffect(()=>warm?warmDepth(lang):undefined,[warm,lang])
  // Keep a stable prefix while scrubbing through 40 layers. A selection changes
  // the view only. It may not recompute the intervention or the fitted head.
  const request=useMemo(()=>active?{lang,s}:null,
    [active,lang,s.scene,s.cut,s.pick,s.tail,s.against,s.dropRank,s.ablate,s.temp,s.seed])
  const comparison=useMemo(()=>request?engine.evaluate(request.s,request.lang):null,[engine,request])
  useEffect(()=>{if(!active)engine.clear()},[engine,active])
  useEffect(()=>()=>engine.clear(),[engine])
  return useMemo(()=>comparison && depthView(comparison,s),[comparison,s])
}

/** Do not interleave the 1 + 1 model with these records. Include all forty
 * outputs so the visitor can replay the origin of any visible difference. */
export function depthRecords(d:DepthLens,s:Setup,key:string) {
  const rows:TraceRecord[]=[]
  const add=(operation:string,values:readonly number[],unit:string,layer:number|null=null,run:DepthRun=d.current)=>{
    rows.push({order:rows.length,input:key,position:run.position,stage:'machine',layer,
      source:'mini',operation,values,unit,scope:'12D text-only pass, 20 + 20, one head, generated weights'})
  }
  const run=d.current
  add('depthIds',run.ids,'text IDs')
  add('depthEntry',run.embedding,'12 values')
  if(run.muted?.channel!==undefined)add('depthSilence',[run.muted.expert,run.position,run.muted.channel+1],'expert, position, dimension',run.muted.layer)
  else if(run.muted)add('depthMute',[run.muted.expert,run.position],'expert, position',run.muted.layer)
  if(d.other)add('depthOther',d.before.ids,'text IDs',null,d.before)
  for(const l of run.layers){
    if(l.id===s.layer){
      add('depthInput',l.input,'12 values',l.id)
      if(l.memory)add('depthGates',l.memory.gates,'4 gates',l.id)
      add('depthRows',l.attention.rows.flatMap(r=>[Number(r.global),r.position,r.length,r.score,r.weight]),'bank, start, length, score, p',l.id)
      add('depthSink',[l.attention.sinkScore,l.attention.sink],'score, p',l.id)
      add('depthAttn',l.afterAttention,'12 values',l.id)
      add('depthFFN',l.ffn,'12 values',l.id)
    }
    add('depthRoutes',l.gate.selected.flatMap((id,i)=>[id,l.gate.scores[id],l.gate.bias[id],l.gate.weights[i]]),'ID, score, bias, λ',l.id)
    add('depthOutput',l.output,'12 values',l.id)
    if(d.differences)add('depthDelta',d.differences[l.id],'12 changes',l.id)
  }
  add('depthHidden',run.hidden,'12 values')
  add('depthLogits',run.choices.flatMap(c=>[c.id,c.logit,c.p]),'ID, logit, p')
  if(d.graph.comparison){
    const {a0,b0,start,end,shift,terms,state,weights}=d.graph.comparison
    add('depthMarginTerms',terms.flatMap((term,i)=>[state[i],weights[i],term]),'ΔH, Wb−Wa, product')
    add('depthMargin',[a0.id,b0.id,start,shift,end],'A, B, reference gap, shift, current gap')
  }
  add('depthDraw',[run.temperature,run.seed,run.draw.id],'T, seed, ID')
  return rows
}
