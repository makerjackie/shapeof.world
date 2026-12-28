/** QA bridge only. The page builds its DepthGraph from the current controls.
 * This file supplies the same fields from the real text-only teaching run,
 * independently of the React state and of the introductory model. */
import type { DepthGraph, Lang, SceneProps } from '../contract'
import { createDepth, depthSpec } from '../mini/depth'
import { vocabulary } from '../mini/sampling'
import { fixture } from './fixture'

const engine=createDepth(), other=createDepth()
export function depthFixture(view:1|2|3, lang:Lang='zh', sentence:0|1=0, layer=14, against=-2, rank=0) {
  const p=fixture('machine',lang,sentence)
  const ids=p.tokens.map(t=>t.id)
  const baseline=engine.run({lang,ids})
  const before=against===-1 ? other.run({lang,ids:fixture('machine',lang,sentence===0 ? 1 : 0).tokens.map(t=>t.id)}) : baseline
  const cut=against>=0 ? against : -1
  const muted=cut<0 ? -1 : baseline.layers[cut].gate.selected[rank] ?? depthSpec.sharedId
  const run=cut<0 ? baseline : engine.run({lang,ids,mute:{layer:cut,expert:muted}})
  const here=run.layers[layer], gate=here.gate
  const outputs=run.layers.map(r=>r.output)
  const differences=against===-2 ? undefined : outputs.map((v,i)=>v.map((x,j)=>x-before.layers[i].output[j]))
  const branches=gate.selected.map((id,i)=>({id,weight:gate.weights[i],contribution:here.contributions[i]}))
  branches.push({id:depthSpec.sharedId,weight:1,contribution:here.shared})
  const head=vocabulary[lang].map(({id},j)=>({candidate:run.choices.find(c=>c.id===id)!,terms:run.terms[j]}))
  const target=(cut<0 ? run : before).choices[0].id
  const row=head.find(r=>r.candidate.id===target)!.terms
  const channel=row.reduce((best,x,i)=>Math.abs(x)>Math.abs(row[best]) ? i : best,0)
  const graph:DepthGraph={
    view,outputs,differences,cut,muted,input:here.input,afterAttention:here.afterAttention,
    expertInput:here.expertInput,branches,expert:branches[rank].id,hidden:run.hidden,head,target,channel,
  }
  const props:SceneProps={
    ...p,grid:null,hidden:run.hidden,embedding:run.embedding,gate,layer,
    candidates:run.choices,choice:target,position:run.position,
    explore:{module:layer+3,modules:[],node:-1,edge:-1,depth:graph},
  }
  return {props,graph,run}
}
