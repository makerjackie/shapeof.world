import { it,expect,describe } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import type { Lang } from './contract'
import { examples } from './evidence'
import { createMini, IMAGE_ROW, IMAGE_START, IMAGE_END, vocabulary } from './mini'
import { networkFrame } from './mini/network'
import { networkOps, type NetworkRequest } from './mini/network-types'
import { initial, enter, edit, publish, restore, stops, textInput, type Setup } from './model'
import { DRAFT, machineIndex, stations, unitAt, VISION } from './pathway'
import { probe } from './wire'
import { pathLinks, pointFor } from './pathFinder'
import { walk } from './walker'

function read(input:NetworkRequest,s:Setup){
  const t={...input,op:s.op,temperature:s.temp,seed:s.seed,channel:s.channel,
    branch:s.globalKey?'global' as const:'local' as const,
    position:s.pick<0?input.position:s.pick+input.imageCount,
    keyPosition:s.keyRow>=0?s.keyRow:undefined,
    expert:s.tiny<0?undefined:s.tiny}
  return networkFrame(t)
}

const trip=(s:Setup,lang:Lang,local=false)=>restore(decodeShareState(encodeShareState(publish(s,lang,local))),lang)

describe('network navigation and the fixed input under every connection',()=>{
  for(const lang of ['zh','en'] as const)for(const scene of [0,1] as const){
    it('links individual numbers across operations in '+lang+' '+scene,()=>{
      let edges=0,visits=0
      for(const image of [[], [IMAGE_START,...Array.from({length:135},(_,i)=>.4+i/300),IMAGE_ROW,IMAGE_END]]){
        const ids=examples[lang][scene].ids
        const run=createMini().run({key:lang+scene,lang,ids,image})
        const request:NetworkRequest={run,lang,position:run.steps.length-1,imageCount:image.length,op:'embedding'}
        for(const op of networkOps){
          const view:Setup={...initial,scene,at:'neurons',op,channel:5,image:!!image.length}
          const n=read(request,view)
          const cache=new Map<string,ReturnType<typeof networkFrame>>()
          for(let k=0;k<n.edges.length;k++){
            const current=probe(n,lang,-1,k,1,1,19)
            const point=pointFor(current)
            expect(point>=0 && point<=12).toBe(true)
            edges++
            for(const link of pathLinks(current,image.length)){
              const future={...view,...link.fields}
              const {node,...rest}=future
              const key=JSON.stringify(rest)
              const frame=cache.get(key)??read(request,future)
              cache.set(key,frame)
              const column=Math.floor(node/1000)
              const y=frame.columns[column]?.values[node%1000]
              if(!Number.isFinite(y)||Math.abs(y-link.value)>1e-10) throw new Error(JSON.stringify({op,k,link,y}))
              const again=trip(future,lang)
              if(again.op!==future.op||again.node!==node||again.channel!==future.channel||again.tiny!==future.tiny||again.keyRow!==future.keyRow||again.pick!==future.pick)throw new Error(JSON.stringify({op,k,link,again}))
              visits++
            }
          }
        }
      }
      expect(edges).toBeGreaterThan(3000)
      expect(visits).toBeGreaterThan(2500)
    })
    it('reaches the original ID when following inputs from the winning word '+lang+scene,()=>{
      const run=createMini().run({lang,ids:examples[lang][scene].ids,key:lang+scene})
      const r:NetworkRequest={run,lang,position:run.steps.length-1,imageCount:0,op:'head'}
      let s:Setup={...initial,at:'neurons',op:'head',scene}
      const seen=new Set<string>()
      let origin=''
      for(let i=0;i<72;i++){
        const frame=read(r,s)
        const a=probe(frame,lang,s.node,s.edge,s.gain,1,19)
        const key=[a.net.op,a.focus.edge,a.net.position,a.net.facts.keyPosition,s.tiny].join('/')
        expect(seen.has(key)).toBe(false)
        seen.add(key)
        origin=a.source!.id
        const link=pathLinks(a,0)[0]
        if(!link)break
        s={...s,...link.fields}
      }
      expect(seen.size).toBeGreaterThan(8)
      expect(origin).toBe('token')
    })
  }
  it('walks matching stations and never plays the optional draft path',()=>{
    function order(s:Setup){
      const out:Setup[]=[]
      let x=walk(s,true)
      while(x&&out.length<60){out.push(x);x=walk(x)}
      return out
    }
    for(const image of [false,true]){
      const sequence=order({...initial,at:'machine',image})
      expect(sequence.some(s=>machineIndex(s)===VISION)).toBe(image)
      expect(sequence).toHaveLength(image?45:44)
      expect(sequence.map(machineIndex)).not.toContain(DRAFT)
    }
    for(let n=0;n<=DRAFT;n++){
      const samples=order({...initial,at:'board',...unitAt(n)})
      expect(samples.map(s=>s.part)).toEqual(stations(n).map((_,i)=>i))
      for(const s of samples){
        const restored=trip(s,'zh')
        expect([machineIndex(restored),restored.part]).toEqual([n,s.part])
      }
    }
    expect(order({...initial,at:'neurons'}).map(s=>s.op)).toEqual(networkOps)
    expect(order({...initial,at:'flow'}).map(s=>s.point)).toEqual(Array.from({length:13},(_,i)=>i))
  })
  it('keeps one temporary intervention stable within its graph and out of private share links',()=>{
    const lang='zh'
    const tail=Array.from({length:64},(_,i)=>vocabulary[lang][i%6].id)
    const s:Setup={...initial,at:'neurons',scene:1,pick:4,layer:14,unit:-1,part:7,op:'head',edge:58,
      keyRow:111,globalKey:true,image:true,crop:53,tiny:7,gain:0,shown:true,temp:1.7,seed:4294967295,tail}
    const shared=trip(s,lang)
    expect(shared.gain).toBe(0)
    expect(shared.edge).toBe(58)
    expect(shared.tail).toEqual(tail)
    expect(textInput(shared,lang).selected).toBe(4)
    const safe=publish(s,lang,true)
    expect(Object.keys(safe).length).toBeLessThanOrEqual(24)
    for(const k of ['n','patch','marker','pick','cut','crop','c','m','t','f'])expect(safe[k]).toBeUndefined()
    const privateRevisit=trip(s,lang,true)
    expect([privateRevisit.gain,privateRevisit.edge,privateRevisit.keyRow]).toEqual([1,-1,-1])
    for(const at of stops)expect(enter(s,at).gain).toBe(1)
    expect(edit(s,{scene:0}).gain).toBe(1)
  })
})
