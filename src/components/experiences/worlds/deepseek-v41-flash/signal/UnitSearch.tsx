import { useEffect, useState } from 'react'
import { ArrowRight } from '@phosphor-icons/react'
import { Range } from '../Controls'
import { expertName, type DepthLens } from '../depth'
import { perLayer } from '../effects'
import { depthSpec, type DepthRun } from '../mini/depth'
import { visible } from '../model'
import type { Session } from '../session'
import { numeric } from '../wire'
import { precise } from './intervene'
import { zoomTo } from './order'
import { probeGates, slots, strongest, unitTotal, width, type Measurement } from './search'

type Props={ui:Session;d:DepthLens}
type Scope='here'|'all'

/** No work before the visitor asks. Time slices are short, and only
 * complete layers reach the view. Hidden pages do no computation. */
function useSearch(source:DepthRun,layer:number,scope:Scope){
  const [rows,display]=useState<Measurement[]>([])
  useEffect(()=>{
    const cases=probeGates(source,layer,scope==='all')
    const size=scope==='all'?unitTotal:slots
    const list:Measurement[]=[]
    let timer=0,closed=false
    const step=()=>{
      if(closed||document.hidden)return
      const end=performance.now()+6
      do{
        const event=cases.next()
        if(event.done)break
        list.push(event.value)
        if(list.length%slots===0)display(list.slice())
      }while(performance.now()<end)
      if(list.length<size)timer=window.setTimeout(step,5)
      else cases.return()
    }
    const resume=()=>{
      window.clearTimeout(timer)
      if(!closed&&!document.hidden&&list.length<size)timer=window.setTimeout(step,16)
    }
    display([])
    document.addEventListener('visibilitychange',resume)
    resume()
    return ()=>{
      closed=true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange',resume)
      cases.return()
    }
  },[source,layer,scope])
  return rows
}

function GateGrid({ui,d,scope,stop}:{scope:Scope;stop:()=>void}&Props){
  const {copy:{line},close,set}=ui
  const rows=useSearch(d.current,d.layer.id,scope)
  const [pinned,pin]=useState(-1)
  const full=scope==='all'
  const size=full?unitTotal:slots
  const ready=rows.length===size
  const flips=rows.filter(x=>x.flipped)
  const best=strongest(rows,true)
  const k=rows[pinned]?pinned:best
  const example=rows[k]
  const max=rows[strongest(rows,false)]?.distance||1
  const first=full&&example?example.layer*slots:0
  const cases=rows.slice(first,first+slots)
  const choose=(id:number)=>pin(id*slots+strongest(rows.slice(id*slots,(id+1)*slots),true))
  const label=(c:Measurement)=>'L'+c.layer+' · '+expertName(c.expert)+' · G'+(c.channel+1)
  const apply=()=>{
    set({...zoomTo(example.layer,'gate'),layer:example.layer,channel:example.channel,
      branchRank:example.slot,against:example.layer,ablate:example.channel,dropRank:example.slot,outputRow:-1,focus:false})
    close()
  }
  return <section className="ds-test-grid" data-measured={rows.length} data-flips={flips.length} data-scope={scope}>
    <div className="ds-eval"><span>{ready?line('首选变化次数','Top flips'):line('正在本机实算','Recomputing locally')}</span>
      <b>{ready?flips.length:rows.length} / {size}</b>
    </div>
    <div className="ds-chips">
      <button type="button" className="ds-stop-lookup" onClick={stop}>
        {ready?line('收起网格','Close grid'):line('停止计算','Stop')}
      </button>
      {!!rows.length&&<button type="button" className="ds-peak-gate" onClick={()=>pin(-1)}>
        {flips.length?line('定位首选变化','Find a flip'):line('定位最大变化','Find peak')}
      </button>}
    </div>
    {full&&<div className="ds-gate-index" role="group" aria-label={line('选择一层','Select a layer')}>
      {Array.from({length:depthSpec.layers},(_,id)=>{
        const has=flips.some(x=>x.layer===id)
        return <button type="button" key={id} data-layer={id} data-flip={has||undefined}
          aria-pressed={example?.layer===id} disabled={rows.length<slots*(id+1)}
          aria-label={'L'+id+(has?line(' · 发生首选变化',' · At least one flip'):'')} onClick={()=>choose(id)}>L{id}</button>
      })}
    </div>}
    {example&&<>
      <small>{line('每列是一个门值，每行是一位专家。青色越亮，分布变得越多。金色表示首选变了，白框是当前格。',
        'Columns are gates and rows are experts. Brighter teal means a larger shift. Gold marks a new leader. The white frame is your selection.')}</small>
      <div className="ds-gate-cases" role="group" aria-label={line('单值干预','Single-value interventions')}>
        <span>L{example.layer}</span>
        {Array.from({length:width},(_,i)=><span key={i}>{i+1}</span>)}
        {Array.from({length:perLayer},(_,rank)=><div key={rank} className="ds-gate-rank">
            <span>{expertName(cases[rank*width].expert)}</span>
            {cases.slice(rank*width,(rank+1)*width).map((c,x)=>{
              const j=first+rank*width+x
              const colour=c.flipped?'255,190,91':'82,236,209'
              const text=label(c)+' · TV '+precise(c.distance)+' · '+visible(c.top.text)
              return <button type="button" key={j} data-case={j} data-flip={c.flipped||undefined}
                data-tv={c.distance} aria-label={text} aria-pressed={j===k} title={text}
                style={{background:'rgba('+colour+','+(.09+.86*c.distance/max)+')'}}
                tabIndex={j===k?0:-1} onClick={()=>pin(j)} onKeyDown={ev=>{
                  const step=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-width,ArrowDown:width} as Record<string,number>)[ev.key]
                  if(!step)return
                  const target=Math.max(first,Math.min(first+slots-1,j+step))
                  ev.preventDefault()
                  pin(target)
                  ev.currentTarget.closest('.ds-gate-cases')?.querySelector<HTMLButtonElement>('[data-case="'+target+'"]')?.focus()
                }}/>
            })}
          </div>)}
      </div>
      <Range name={line('选一格','Case')} min={1} max={slots} show={'G'+(example.channel+1)}
        value={k-first+1} set={v=>pin(first+v-1)}/>
      <div className="ds-measurement" data-site={label(example)} data-lead={example.top.id}>
        <div className="ds-eval"><span>{label(example)}</span><b>{numeric(example.value,5)} → 0</b></div>
        <div className="ds-eval"><span>{visible(example.original.text)}</span>
          <b>{precise(example.original.p)} → {precise(example.p)}</b></div>
        <div className="ds-eval"><span>{line('当前首选','Leader')}</span><b>{visible(example.top.text)} · {precise(example.top.p)}</b></div>
        <div className="ds-eval"><span>{line('更换专家的层数','Layers rerouted')} · {example.changed}</span><b>TV {precise(example.distance)}</b></div>
      </div>
      <button type="button" className="ds-match ds-apply-gate" onClick={apply}>{line('回到网络，关闭这一格','Apply this to the network')} <ArrowRight/></button>
      <small>{line('TV 是两次六项分布的总变差距离，取各项概率差的绝对值，求和再除以二。亮度按已测最大值缩放。',
        'TV is half the sum of the absolute probability changes over all six choices. Brightness is scaled to the largest measured TV.')}</small>
    </>}
  </section>
}

export function UnitSearch({ui,d}:Props){
  const {copy:{line}}=ui
  const [scope,choose]=useState<Scope|null>(null)
  return <div className="ds-lookup">
    <p>{line('从原始网络出发，每次只归零当前词的一处 SiLU 输出。每层 7 位专家，每位 12 个值。',
        'Start from the intact network. Zero one SiLU output for this token per run. Each layer has seven participating experts with twelve values each.')}</p>
    {scope?<GateGrid key={scope} ui={ui} d={d} scope={scope} stop={()=>choose(null)}/>:
      <div className="ds-chips">
        <button type="button" className="ds-measure-layer" onClick={()=>choose('here')}>{'L'+d.layer.id+' · '+line('试 84 个数','Test 84')}</button>
        <button type="button" className="ds-measure-all" onClick={()=>choose('all')}>{line('40 层 · 试完 3,360 个','40 layers · Test all 3,360')}</button>
      </div>}
  </div>
}
