import type { Lang } from '../contract'
import { expertName, type DepthLens } from '../depth'
import type { Setup } from '../model'
import { visible } from '../model'
import { zoomTo } from './order'

/** Bookmarks and counts only. Regenerate with DS_UNIT_SWEEP=1 in channel.test.ts.
 * For the last position of the four unmodified prompts, temperature 1.
 * Each bookmark points to the largest TV change with a top-1 reversal, if
 * one exists, or the largest TV change otherwise. No logits are stored. */
const audit={
  zh:[{layer:7,slot:6,k:5,flips:1},{layer:35,slot:6,k:9,flips:0}],
  en:[{layer:0,slot:6,k:6,flips:208},{layer:3,slot:5,k:9,flips:77}],
}
export function exampleUnit(s:Setup,lang:Lang){
  return audit[lang][s.scene]
}
export function visitUnit(s:Setup,d:DepthLens){
  const off=d.current.muted
  const {layer,slot,k}=off?.channel!==undefined?
    {layer:off.layer,slot:s.dropRank,k:off.channel}:
    !s.cut&&d.canCompare&&!off?exampleUnit(s,d.current.lang):
    {layer:s.layer,slot:s.branchRank,k:s.channel}
  return {...zoomTo(layer,'gate'),layer,branchRank:slot,channel:k,
    outputRow:-1,focus:false,against:off?s.against:-2}
}
export function changeUnit(s:Setup,dim:number){
  const base={channel:dim,node:-1,edge:-1,outputRow:-1,shown:true}
  return s.against>=0?{...base,against:-2,ablate:-2}:
    {...base,against:s.layer,dropRank:s.branchRank,ablate:dim}
}
export const precise=(p:number)=>(p*100).toFixed(2)+'%'
export function outcome(d:DepthLens){
  const {current,before}=d
  const original=before.choices[0]
  const after=current.choices.find(c=>c.id===original.id)!
  const now=current.choices[0]
  const change=original.id!==now.id
  const originalName=visible(original.text)
  const winner=visible(now.text)
  const off=current.muted
  const focus=off?'L'+off.layer+' '+expertName(off.expert)+(off.channel===undefined?'':' G'+(off.channel+1)):''
  return {original,after,now,change,originalName,winner,focus}
}
