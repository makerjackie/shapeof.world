import { CaretRight } from '@phosphor-icons/react'
import { expertName, type DepthLens } from '../depth'
import type { Session } from '../session'
import { UnitSearch } from './UnitSearch'
import { numeric } from '../wire'
import { changeUnit, exampleUnit, outcome, precise, visitUnit } from './intervene'

type Shared={ui:Session;d:DepthLens}

export function UnitEntry({ui,d}:Shared) {
  const {lab:{s},copy:{line},set}=ui
  const k=d.current.muted?.channel
  return <button type="button" className="ds-inline ds-open-coordinate" onClick={()=>set(visitUnit(s,d))}>
    {k===undefined?line('只关一个数','One value'):line('回到 ','See ')+'G'+(k+1)}<CaretRight/>
  </button>
}

export function SwitchUnit({ui,d,dim}:Shared&{dim:number}){
  const {lab:{s},copy:{line},set}=ui
  const off=d.current.muted
  const active=off?off.channel!==undefined?'G'+(off.channel+1):expertName(off.expert):'G'+(dim+1)
  return <button type="button" className="ds-block-coordinate" aria-pressed={!!off}
    onClick={()=>set(changeUnit(s,dim))}>
    {off?line('恢复 ','Restore '):line('关掉 ','Mute ')}{active}
  </button>
}

/** Vertical length = norm of the 12-coordinate difference. A gold bar
 * records at least one replacement in the routed top six at that layer. */
export function Ripple({ui,d,close}:Shared&{close?:boolean}) {
  const {lab:{s},copy:{line},set}=ui
  const {original,after,now,change,originalName,winner}=outcome(d)
  const peak=d.deltas[d.peak]||1
  return <button type="button" className="ds-assembly ds-ripple" data-first={original.text}
    data-p={original.p} data-after={after.p} data-now={now.text} data-leading={now.p} data-changed={d.changed}
    onClick={()=>{set({depth:1,layer:d.cutLayer,branchRank:s.dropRank,outputRow:-1,shown:true,focus:false});if(close)ui.close()}}>
    <span className="ds-effect"><b>{originalName}</b> {precise(original.p)} → {precise(after.p)}
      {change&&<strong>{winner} {precise(now.p)}</strong>}
    </span>
    <svg viewBox="0 0 160 20" preserveAspectRatio="none" aria-hidden="true">
      {d.deltas.map((delta,i)=>{
        const height=2+delta/peak*18
        return <rect key={i} x={i*4} y={20-height} width="2.8" height={height} rx="1"
          fill={d.switches[i]?'var(--wk-accent)':delta?'var(--ds-teal)':'#688698'}/>
      })}
    </svg>
    <span>{line('看 40 层变化','Trace 40 layers')} <CaretRight/></span>
  </button>
}

export function Impact({ui,d}:Shared){
  const {lab:{s,lang},copy:{line}}=ui
  const active=d.current.muted?.channel!==undefined
  const {focus}=outcome(d)
  const e=d.projection
  const {flips}=exampleUnit(s,lang)
  return <>
    {active&&<>
      <div className="ds-eval"><span>{line('只归零一处','One zeroed value')}</span><b>{focus}</b></div>
      {e.blocked!==null&&<code>SiLU({numeric(e.clampedGate[e.blocked],6)}) = {numeric(e.silu[e.blocked],6)} → 0</code>}
      <p>{line('只改当前词这一次乘法的输入。权重不变，这一层还是刚才的六个专家，后面有 '+d.changed+' 层换了人。下图金色表示换了专家，条越高，12 个输出数值整体变得越多。',
        'One input to one multiplication for this token changes. The weights and the six experts at that layer stay fixed. Gold marks the '+d.changed+' layers that changed their expert sets. Bar height is the norm of the change in each output vector.')}</p>
      <Ripple ui={ui} d={d} close/>
    </>}
    {!s.cut&&d.canCompare&&s.temp===1&&<small className="ds-unit-audit">{line(
      '固定原句复验 · 在末词逐一关闭 40 层 × 7 位专家 × 12 个门值，每次只关一个。3,360 次里有 '+flips+' 次改变了首选。只适用于这句和这组微型权重。',
      'Fixed-prompt audit at the final token. Mute one gate at a time across 40 layers × 7 experts × 12 values. The top choice changed in '+flips+' of 3,360 tests for this prompt and these miniature weights.')}</small>}
    <UnitSearch ui={ui} d={d}/>
  </>
}
