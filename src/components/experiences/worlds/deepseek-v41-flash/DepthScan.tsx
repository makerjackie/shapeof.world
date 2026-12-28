import { useEffect, useState } from 'react'
import { UnitSearch } from './signal/UnitSearch'
import { ArrowRight } from '@phosphor-icons/react'
import { Tabs } from '~/components/experiences/world-kit'
import { expertName, type DepthLens } from './depth'
import { interventions, perLayer, sweepSize, type Effect } from './effects'
import { pct, visible } from './model'
import { Range } from './Controls'
import type { Session } from './session'

type Metric='distance'|'changed'|'flipped'
function score(item:Effect,metric:Metric){
  return metric==='flipped'?Number(item.flipped):item[metric]
}

// Spend a few milliseconds per batch. Stop completely on hide/unmount and
// never store identifiers, images or measurements in persistent storage.
function useMeasures(d:DepthLens){
  const [rows,display]=useState<Effect[]>([])
  const source=d.current
  useEffect(()=>{
    const work=interventions(source)
    const results:Effect[]=[]
    let timer=0, closed=false
    const step=()=>{
      if(closed || document.hidden)return
      const deadline=performance.now()+7
      do {
        const next=work.next()
        if(next.done)break
        results.push(next.value)
      }while(performance.now()<deadline)
      if(results.length===sweepSize||results.length%perLayer<3)display(results.slice())
      if(results.length<sweepSize)timer=window.setTimeout(step,5)
      else work.return()
    }
    const resume=()=>{
      window.clearTimeout(timer)
      if(!document.hidden && !closed && results.length<sweepSize)timer=window.setTimeout(step,15)
    }
    document.addEventListener('visibilitychange',resume)
    resume()
    return ()=>{
      closed=true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange',resume)
      work.return()
    }
  },[source])
  return rows
}

export function DepthScan(props:{ui:Session;d:DepthLens}){
  const [one,select]=useState(false)
  const {line}=props.ui.copy
  return <>
    <div className="ds-chips ds-scan-types">
      <button type="button" aria-pressed={!one} onClick={()=>select(false)}>{line('关一个专家','Mute one expert')}</button>
      <button type="button" className="ds-one-gate" aria-pressed={one} onClick={()=>select(true)}>{line('只关一个数','Mute one value')}</button>
    </div>
    {one?<UnitSearch {...props}/>:<ExpertScan {...props}/>}
  </>
}

function ExpertScan({ui,d}:{ui:Session;d:DepthLens}) {
  const {copy:{line},set,close}=ui
  const rows=useMeasures(d)
  const [pin,choose]=useState(-1)
  const [metric,measure]=useState<Metric>('distance')
  const strongest=rows.reduce((best,item)=>
    !best || score(item,metric)>score(best,metric)?item:best,rows[0])
  const max=strongest && score(strongest,metric)
  const example=rows[pin]??strongest
  const total=rows.filter(x=>x.flipped).length
  const ready=rows.length===sweepSize
  const view=example?example.layer*perLayer+example.slot:-1
  const label=(item:Effect)=>'L'+item.layer+' · '+expertName(item.expert)
  const value=(item:Effect)=>metric==='flipped'?item.flipped?line('改变','Flip'):line('不变','Same'):
    metric==='distance'?pct(item.distance):String(item.changed)
  function apply(item:Effect) {
    set({depth:1,layer:item.layer,branchRank:item.slot,against:item.layer,ablate:-2,dropRank:item.slot,outputRow:-1,
      shown:true,focus:false})
    close()
  }
  return <section className="ds-effect-map" data-measures={rows.length}>
    <p>{line('从完整网络出发，每次只关掉所选文字位置的一条专家支路，再算到词表。每列是一层，前六行按入选顺序排列，最后一行是共享专家 S。',
      'Rerun from the intact network, muting just one expert at the selected text position. Columns are layers. Rows are the six selected ranks and shared expert S.')}</p>
    <Tabs label={line('颜色表示','Colour represents')} value={metric} onChange={key=>{measure(key as Metric);choose(-1)}}
      tabs={[{id:'distance',label:line('分布变化','Distance')},{id:'changed',label:line('换人层数','Reroutes')},{id:'flipped',label:line('首选改变','Top flips')}]}/>
    <div className="ds-eval"><span>{ready?line('首选变化次数','Top flips'):line('本机计算中','Computing locally')}</span>
      <b>{ready?total:rows.length} / {sweepSize}</b></div>
    {([0,20] as const).map(start=><div key={start} className="ds-sweep-grid">
      <span/><b>{'L'+start}</b><b>{'L'+(start+19)}</b>
      {Array.from({length:perLayer},(_,rank)=>
        <div className="ds-effect-strip" key={rank}>
          <span>{rank===6?'S':rank+1}</span>
          {Array.from({length:20},(_,offset)=>{
            const i=(start+offset)*perLayer+rank
            const item=rows[i]
            const alpha=item&&max?score(item,metric)/max:0
            const color=metric==='flipped'?'255,193,111':metric==='changed'?'183,177,255':'82,236,209'
            const text=item?label(item)+' · '+value(item):'…'
            return <button type="button" aria-pressed={view===i} key={offset} className="ds-effect-cell"
              aria-label={text} title={text} data-index={i} disabled={!item}
              style={{background:item?'rgba('+color+','+(.072+.92*alpha)+')':undefined}}
              tabIndex={i===view?0:-1}
              onClick={()=>choose(i)} onKeyDown={e=>{
                const step=({ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1} as Record<string,number>)[e.key]
                if(!step)return
                const target=Math.max(0,Math.min(rows.length-1,i+step))
                e.preventDefault()
                choose(target)
                e.currentTarget.closest('.ds-effect-map')?.querySelector<HTMLButtonElement>('[data-index="'+target+'"]')?.focus()
              }}/>
          })}
        </div>)}
    </div>)}
    {example&&<>
      <div className="ds-eval ds-map-label"><span>{label(example)} · {value(example)}</span>
        <small>{line('最亮 ','Peak ')}{value(strongest)}</small></div>
      {ready && <Range name={line('选一格','Case')} min={1} max={sweepSize} value={view+1} set={v=>choose(v-1)} show={String(view+1)}/>}
      <div className="ds-eval ds-scan-outcome"><span>{visible(example.original.text)} · {pct(example.original.p)} → {pct(example.p)}</span>
        <b>{line('首选 ','Top ')}{visible(example.top.text)}</b></div>
      <p>{line('后面有 '+example.changed+' 层更换了至少一个专家。只调换名次不算换人。',
        example.changed+' later layers replaced at least one expert. A change in order alone is excluded.')}</p>
      <div className="ds-chips">
        <button type="button" className="ds-apply-case" onClick={()=>apply(example)}>{line('在全网看这次变化','See on network')}<ArrowRight/></button>
        <button type="button" onClick={()=>choose(-1)}>{line('回到最大值','Find maximum')}</button>
      </div>
    </>}
    <small>{line('颜色从零到本图最大值。分布变化用总变差距离表示，六个候选的概率差取绝对值，求和再除以二。首选变化按最高分的编号判断。','Each scale runs from zero to this chart’s maximum. Distance is half the sum of the six absolute probability changes. A flip means the top-scoring ID changed.')}</small>
    <code>TV = ½ Σ |p′ − p| · T = {d.current.temperature}</code>
  </section>
}
