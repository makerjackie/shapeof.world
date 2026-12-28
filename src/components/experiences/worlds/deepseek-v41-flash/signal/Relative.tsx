import { useState } from 'react'
import { Range } from '../Controls'
import type { Detail } from '../DepthCells'
import { depthSpec } from '../mini/depth'
import { visible } from '../model'
import { numeric } from '../wire'
import { relativePhase } from './offsets'

/** Gold and teal share a scale. The pale rays are the actual pair before
 * this temporary offset. Moving both gives a visible rotation while the
 * raw score and curve stay fixed. Only integer offsets are joined here. */
export function Relative({ui,d,pair=0}:Detail&{pair?:number}){
  const {lab:{input},copy:{line}}=ui
  const [common,slide]=useState(0)
  const [extra,separate]=useState(0)
  const [row,select]=useState(0)
  const l=d.layer
  const {localCount,q}=l.attention
  const i=Math.min(row,localCount-1)
  const run=relativePhase(l,i,common,extra)
  const {key,query,memory,score,path}=run
  const ch=6+pair*2
  const norm=(x:readonly number[])=>Math.hypot(x[ch],x[ch+1])
  const scale=55/Math.max(norm(query),norm(memory),1e-12)
  const low=Math.min(...path),high=Math.max(...path)
  const x=(i:number)=>158+9.75*i
  const y=(n:number)=>111-66*(n-low)/(high-low||1)
  const angle=(v:readonly number[],color:string,old=false)=>{
    const x=69+scale*v[ch], y=75-scale*v[ch+1]
    return <g opacity={old?.37:1}>
      <line x1="69" y1="75" x2={x} y2={y} stroke={color} strokeWidth="2.1"
        strokeDasharray={old?'3 3':undefined}/>
      {!old&&<circle cx={x} cy={y} r="3.5" style={{fill:color}}/>}
    </g>
  }
  return <section className="ds-relative" data-initial={key.score} data-score={score}
    data-gap={run.distance} data-query={run.qPosition} data-key={run.kPosition}
    data-xy={[query[ch],query[ch+1],memory[ch],memory[ch+1]].join(',')}>
    <h4>{line('把查询和键一起挪，会怎样？','What if both positions move?')}</h4>
    <small>{line('固定这对查询和局部键。先滑「一起移动」，再单独移查询。左图看一对分量，右图看全部 12 维的分数。',
      'Keep this query and local key. Move both, then move just the query. Left shows one pair. Right shows the full 12D score.')}</small>
    <div className="ds-eval"><span style={{color:'var(--wk-accent)'}}>Q · {run.qPosition}</span>
      <span style={{color:'var(--ds-teal)'}}>K · {run.kPosition}</span>
      <b>{line('相距 ','Gap ')}{run.distance}</b></div>
    <svg viewBox="0 0 328 144" className="ds-graph" aria-hidden="true">
      <circle cx="69" cy="75" r="55" className="ds-ring"/>
      <path className="ds-grid" d="M8 75H130 M69 14V136 M158 38V116H316"/>
      {angle(q,'#ffcd76',true)}{angle(key.kv,'#67e6c9',true)}
      {angle(query,'#ffcd76')}{angle(memory,'#67e6c9')}
      <text x="6" y="13">i = {depthSpec.rotaryPairs[pair]}</text>
      <text x="159" y="21">{line('分数','Score')} {numeric(score,5)}</text>
      <polyline points={path.map((n,j)=>x(j)+','+y(n)).join(' ')} fill="none" stroke="#73d5ff" strokeWidth="1.55"/>
      {path.map((n,j)=><circle key={j} r="1.65" cx={x(j)} cy={y(n)} style={{fill:'#91d7ff'}}/>)}
      <circle r="4.6" cx={x(extra)} cy={y(score)} style={{fill:'#ffd07a'}}/>
      <text x="158" y="135">+0</text><text x="236" textAnchor="middle" y="135">Δp</text>
      <text x="314" y="135" textAnchor="end">+16</text>
    </svg>
    <Range name={line('一起移动','Move both')} min={0} max={48} value={common} show={'+'+common} set={slide}/>
    <Range name={line('只移查询','Q only')} min={0} max={16} value={extra} show={'+'+extra} set={separate}/>
    {localCount>1&&<Range name={line('原键位置','Original K')} min={0} max={localCount-1} value={i} show={'#'+key.position} set={select}/>}
    <div className="ds-eval"><span>{visible(input.tokens[key.position].text)} · K{ch+1}, K{ch+2}</span>
      <b>{numeric(key.score,5)} → {numeric(score,5)}</b></div>
    <small>{line('同转一个角度，夹角和点积不变。只移查询时，相对角度变了。这里固定所选词和可见范围，只重算 Q · K / √12，不向原文插字。',
      'A shared rotation preserves the angle and dot product. Moving Q alone changes their relative angle. This test holds text and visibility fixed and recomputes only Q · K / √12.')}</small>
  </section>
}
