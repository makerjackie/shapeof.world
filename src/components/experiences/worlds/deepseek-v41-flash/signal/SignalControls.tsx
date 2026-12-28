import { ArrowLeft, ArrowRight, CaretRight, Graph, ListNumbers } from '@phosphor-icons/react'
import { Transport } from '~/components/experiences/world-kit'
import { pct, visible } from '../model'
import { Range } from '../Controls'
import type { Session } from '../session'
import type { DepthLens } from '../depth'
import { expertName } from '../depth'
import { numeric } from '../wire'
import { names, describe } from './words'
import { selectStep, zoomTo } from './order'
import type { Circuit } from './path'
import '../styles/signal.css'

export type SignalProps={ui:Session;d:DepthLens;q:Circuit}

export function SignalEntry({ui}:{ui:Session}){
  const l=ui.lab.s.layer
  return <button type="button" className="ds-inline ds-open-signal" onClick={()=>ui.set(zoomTo(l))}>
    <Graph/>{ui.copy.line('追踪这一层','Trace layer')}<CaretRight/>
  </button>
}

export function Datum({q}:{q:Circuit}) {
  return <span className="ds-signal-numbers" data-from={q.x} data-to={q.y} data-term={q.link.term} data-w={q.link.weight}
    data-transform={q.step}>
    {numeric(q.x,3)} {q.step?'→ '+q.step+' →':'× '+numeric(q.link.weight,3)+' ≈'} <b>{numeric(q.link.term,4)}</b>
  </span>
}

export function liveDimension(q:Circuit,k:number){
  if(q.name==='gate'||q.name==='up'||q.name==='product')return q.link.j
  if(q.name==='down')return q.link.i
  return k
}

export function SignalControls({ui,d,q}:SignalProps) {
  const {copy:{line},open,lab:{s},set,running,play}=ui
  const {order,index,name}=q
  const next=order[index+1]
  const jump=()=> {
    if(next)set(selectStep(index+1))
    else if(s.layer<39)set({...zoomTo(s.layer+1),layer:s.layer+1})
    else set({depth:3,node:-1,edge:-1,shown:true})
  }
  const nextLabel=next?line(...names[next]):s.layer<39?'L'+(s.layer+1):line('读出','Head')
  const row=q.axis==='row' && q.size>1
  const expert=name==='router'?q.net.columns[2].labels![s.branchRank]:expertName(d.projection.id)
  const {ids}=describe(d,s,q)
  const curved=name==='gate'||name==='product'
  const id=curved?'silu':ids[0]
  const dim=liveDimension(q,s.channel)
  const read=()=>{
    if(curved)set({channel:dim})
    ui.explain(id)
  }
  const end=q.order.length-1
  const keys=name==='index'?line('索引位置','Indexed key'):line('读取位置','Read row')
  return <>
    <div className="ds-runline ds-signal-nav" data-signal={name}>
      <button type="button" className="ds-quiet ds-return-layer" onClick={()=>set({depth:2,shown:true,focus:false})}>
        <ArrowLeft/> L{s.layer}</button>
      <label className="ds-pick-stage"><ListNumbers/>{line(...names[name])}
        <select aria-label={line('跳到算式','Choose operation')} value={index}
          onChange={e=>set(selectStep(Number(e.currentTarget.value)))}>
          {order.map((op,i)=><option key={op} value={i}>{i+1} · {line(...names[op])}</option>)}
        </select>
      </label>
      <button type="button" className="ds-inline ds-next-stage" onClick={jump}>{nextLabel} <ArrowRight/></button>
    </div>
    <Transport label={line('逐步看本层计算','Operations in this layer')} value={index} max={end} step={1}
      playing={running} onPlay={play} playLabel={running?line('暂停','Pause'):line('从本层输入开始播放','Play from the layer input')}
      start={line('层内','Layer')} readout={index+1+' / '+order.length}
      onChange={n=>set(selectStep(n),'signal-step',n/end)}/>
    <div className="ds-signal-axis">
      {row?<Range name={keys} min={1} max={q.size} value={q.row+1} show={q.here}
        set={n=>set({keyRow:n-1,node:-1,edge:-1},'signal-key',n/q.size)}/>:
        q.axis==='branch' && (name==='sum'||name==='router')?
          <Range name={line('专家','Expert')} min={1} max={7} value={s.branchRank+1} show={expert}
            set={n=>set({branchRank:n-1,node:-1,edge:-1},'signal-id',n/7)}/>:
          <Range name={line('分量','Coordinate')} min={1} max={12} value={dim+1} show={String(dim+1)}
            set={n=>set({channel:n-1,node:-1,edge:-1},'signal-coordinate',n/12)}/>}
    </div>
    <button type="button" className="ds-assembly ds-signal-term" onClick={open} data-link={q.focus.edge}>
      <span>{q.start} → {q.end}</span><Datum q={q}/><CaretRight/>
    </button>
    <div className="ds-runline ds-signal-more">
      <button type="button" className="ds-quiet ds-signal-guide" onClick={read}>
        {curved?line('看 SiLU 曲线','Plot SiLU'):line('看原理','How it works')}<CaretRight/>
      </button>
      {q.axis==='branch'&&name!=='sum'&&name!=='router'?
        <button type="button" className="ds-inline ds-switch-branch" onClick={()=>set({branchRank:(s.branchRank+1)%7,node:-1,edge:-1})}>
          {line('换专家 ','Expert ')}{expert} ↻</button>:
        <button type="button" className="ds-inline ds-signal-results" onClick={()=>set({depth:3,shown:true})}>
          {visible(d.winner.text)} · {pct(d.winner.p)}<CaretRight/></button>}
    </div>
    <p className="ds-support">{line('球是数值。点球看输入，点线看它贡献多少。点算式核对完整一行。',
      'Each sphere stores a value. Select a sphere for its inputs or a wire for its contribution. Open the expression to see the complete row.')}</p>
  </>
}
