import { ArrowLeft, ArrowRight, CaretDown, CaretRight, Graph, ListNumbers } from '@phosphor-icons/react'
import { Transport } from '~/components/experiences/world-kit'
import { pct, visible } from '../model'
import { Range } from '../Controls'
import type { Session } from '../session'
import type { DepthLens } from '../depth'
import { expertName } from '../depth'
import { numeric } from '../wire'
import { LivePlot } from './LivePlot'
import { Ripple, SwitchUnit } from './Unit'
import { names, describe } from './words'
import { locateOutline, outline, visitOutline, locateStep, selectStep, tourLength, visitStep, zoomTo } from './order'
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
  if(q.name==='down')return q.link.j
  return k
}

export function SignalControls({ui,d,q}:SignalProps) {
  const {copy:{line},open,lab:{s},set,running,play}=ui
  const {order,index,name}=q
  const guide=s.tour===3
  const stop=guide?locateOutline(s.layer,index):-1
  const following=guide?outline[stop+1]:undefined
  const next=order[index+1]
  const jump=()=> {
    if(guide)set(following?visitOutline(stop+1):{depth:3,shown:true})
    else if(next)set(selectStep(index+1))
    else if(s.layer<39)set({...zoomTo(s.layer+1),layer:s.layer+1})
    else set({depth:3,node:-1,edge:-1,shown:true})
  }
  const nextLabel=guide?following?(following.layer===s.layer?line(...names[following.name]):'L'+following.layer):line('读出','Head'):next?line(...names[next]):s.layer<39?'L'+(s.layer+1):line('读出','Head')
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
  const tour=s.tour
  const address=guide?stop:tour?locateStep(s.layer,index):index
  const end=(guide?outline.length:tour?tourLength:order.length)-1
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
    <div className="ds-signal-track">
      <label className="ds-walk-mode">
        {guide?line('导览','Tour'):tour?tour===2?line('快放','Fast'):line('全程','Full'):line('单层','Layer')}<CaretDown/>
        <select aria-label={line('播放范围和速度','Playback range and speed')} value={tour}
          onChange={e=>{
            const mode=Number(e.currentTarget.value) as 0|1|2|3
            set(mode===3?visitOutline(0):{tour:mode,shown:true})
          }}>
          <option value={3}>{line('精简导览 · ','Guided tour · ')+outline.length+line(' 步',' steps')}</option>
          <option value={0}>{line('本层 · ','This layer · ')+order.length+line(' 步',' steps')}</option>
          <option value={1}>{line('全程 · ','All layers · ')+tourLength+line(' 步',' steps')}</option>
          <option value={2}>{line('全程快放 · ','All layers, fast · ')+tourLength+line(' 步',' steps')}</option>
        </select>
      </label>
      <Transport label={tour?line('全网计算位置','Step across all layers'):line('逐步看本层计算','Operations in this layer')}
        value={address} max={end} step={1} playing={running} onPlay={play}
        playLabel={running?line('暂停','Pause'):tour?line('从这里播到读出','Continue to readout'):line('从本层输入开始播放','Play from the layer input')}
        readout={address+1+' / '+(end+1)}
        onChange={n=>set(guide?visitOutline(n):tour?visitStep(n):selectStep(n),'signal-step',n/end)}/>
    </div>
    <div className="ds-signal-axis">
      {name==='phase'?<Range name={line('查询分量','Query axis')} min={1} max={12}
        value={q.link.j+1} show={'Q'+(q.link.j+1)}
        set={n=>set({channel:n-1,node:999+n,edge:-1},'signal-coordinate',n/12)}/>:
        row?<Range name={keys} min={1} max={q.size} value={q.row+1} show={q.here}
        set={n=>set({keyRow:n-1,node:-1,edge:-1},'signal-key',n/q.size)}/>:
        q.axis==='branch' && (name==='sum'||name==='router')?
          <Range name={line('专家','Expert')} min={1} max={7} value={s.branchRank+1} show={expert}
            set={n=>set({branchRank:n-1,node:-1,edge:-1},'signal-id',n/7)}/>:
          <Range name={line('分量','Coordinate')} min={1} max={12} value={dim+1} show={String(dim+1)}
            set={n=>set({channel:n-1,node:-1,edge:-1},'signal-coordinate',n/12)}/>}
    </div>
    {curved&&d.current.muted?.channel!==undefined&&s.layer===d.cutLayer&&d.projection.id===d.current.muted.expert?<Ripple ui={ui} d={d}/>:<button type="button" className="ds-assembly ds-signal-term" onClick={open} data-link={q.focus.edge}>
      <span>{q.start} → {q.end}</span><Datum q={q}/><CaretRight/>
    </button>}
    <div className="ds-runline ds-signal-more">
      <button type="button" className="ds-quiet ds-signal-guide" onClick={read}>
        {curved?line('SiLU 曲线','Plot SiLU'):line('看原理','How it works')}<CaretRight/>
      </button>
      {q.axis==='branch'&&name!=='sum'&&name!=='router'?
        <button type="button" className="ds-inline ds-switch-branch" onClick={()=>set({branchRank:(s.branchRank+1)%7,node:-1,edge:-1})}>
          {line('换专家 ','Expert ')}{expert} ↻</button>:
        <button type="button" className="ds-inline ds-signal-results" onClick={()=>set({depth:3,shown:true})}>
          {visible(d.winner.text)} · {pct(d.winner.p)}<CaretRight/></button>}
      {curved&&<SwitchUnit ui={ui} d={d} dim={dim}/>}
    </div>
    <div className="ds-inline-visual"><LivePlot ui={ui} d={d} q={q}/></div>
    <p className="ds-support">{guide?line('完整展开 L2，其余层选取关键步骤。全部 40 层都在计算。','See every step of L2 plus selected operations elsewhere. All 40 layers run.'):tour?line('全程可以跨层拖动。并行支路依次展示，播放速度不反映运行耗时。','Scrub across all layers. Parallel branches are shown in sequence. Playback speed is independent of runtime.'):line('球是数值。点球看输入，点线看它贡献多少。点算式核对完整一行。',
      'Each sphere stores a value. Select a sphere for its inputs or a wire for its contribution. Open the expression to see the complete row.')}</p>
  </>
}
