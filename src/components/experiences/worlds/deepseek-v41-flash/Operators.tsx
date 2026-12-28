import { ArrowLeft, CaretRight } from '@phosphor-icons/react'
import { Evidence } from './Controls'
import { operators, type OperatorId, type Pair } from './evidence/operators'
import { unitName } from './inside'
import { DRAFT, FIRST, HEAD, isBlock, stations, tr, unitAt } from './pathway'
import { Experiment } from './Probes'
import type { Session } from './session'

type UI = { ui:Session }

const groups: [Pair, OperatorId[]][] = [
  [['输入与视觉','Input and vision'], ['tokenize','embed','patch','vit','visionRope','visionMlp','align','merge']],
  [['位置信息与记忆','Position and memory'], ['rope','yarn','ced','engramHash','engram','window','global','compress','index','candidate','reuse']],
  [['层内的数据流','Through a layer'], ['fork','rms','mhc','query','kv','attend','sink','out','route','expert','sum']],
  [['激活与归一化','Activations and normalization'], ['silu','swiglu','sigmoid','relu','gelu','softplus','softmax','sinkhorn']],
  [['读出、草稿与存储','Readout, drafting and storage'], ['collapse','head','sample','draft','verify','precision','weightPrecision']],
]

export function Learn({ui,ids}:UI & {ids:readonly OperatorId[]}) {
  return <div className="ds-chips">{ids.map(id=>
    <button type="button" key={id} data-topic={id} aria-pressed={id===ui.topic} onClick={()=>ui.explain(id)}>
      {tr(ui.lab.lang,operators[id].name)}
    </button>)}</div>
}

export function Library({ui}:UI) {
  const {copy:{line},lab:{lang}}=ui
  return <details className="ds-library">
    <summary>{line('查运算原理','All operations')} · {Object.keys(operators).length}</summary>
    {groups.map(([name,ids]) => <section key={name[1]}>
      <h4>{tr(lang,name)}</h4>
      <Learn ui={ui} ids={ids}/>
    </section>)}
  </details>
}

/** Build references from the very same stations that drive picking and math.
 * Multiple appearances point to one entry, never to a duplicate explanation. */
function Locate({ui,id}:UI & {id:OperatorId}) {
  const {lab:{lang,unit},go,copy:{line}}=ui
  const parts=Array.from({length:DRAFT+1},(_,u)=>
    stations(u).flatMap((p,i)=>p.ops.includes(id)?[i]:[]))
  const blocks=parts.flatMap((list,u)=>isBlock(u) && list.length?[u]:[])
  const others=parts.flatMap((list,u)=>!isBlock(u) && list.length?[u]:[])
  const active=parts[unit].length?unit:blocks[0]??others[0]
  const jump=(u:number,i=parts[u][0])=>go('board',{...unitAt(u),part:i,shown:true})
  const whole=blocks.length===HEAD-FIRST
  return <section className="ds-locate">
    <h4>{line('在哪里能看到？','Where can I find this?')}</h4>
    {!!blocks.length && <>
      <p>{whole ? line('全部 40 层','All 40 layers')+' · L0–L39' :
        line('涉及的主干层','Related backbone layers')+' · '+blocks.length}</p>
      <div className="ds-layer-map">
        {parts.slice(FIRST,HEAD).map((list,i)=>
          <button type="button" key={i} disabled={!list.length} aria-pressed={unit===FIRST+i}
            aria-label={'L'+i} data-layer={i} onClick={()=>jump(FIRST+i)}>{i}</button>
        )}
      </div>
    </>}
    {!!others.length && <div className="ds-chips">{others.map(u=>
      <button type="button" key={u} onClick={()=>jump(u)} aria-pressed={unit===u}>{unitName(u,lang)}</button>
    )}</div>}
    {active!=null && <div className="ds-chips">{parts[active].map(i=>
      <button type="button" key={i} onClick={()=>jump(active,i)}>
        {unitName(active,lang)} · {stations(active)[i].tag} <CaretRight />
      </button>)}</div>}
  </section>
}

export function Principle({ui,id}:UI & {id:OperatorId}) {
  const {lab:{lang},copy:{line},w}=ui
  const entry=operators[id]
  return <>
    <button type="button" className="ds-back-facts ds-quiet" onClick={()=>ui.setTopic(undefined)}>
      <ArrowLeft />{line('回到当前步骤','Back to this step')}
    </button>
    <Evidence type="architecture">{w.architecture} · DeepSeek-V4.1-Flash</Evidence>
    <p>{tr(lang,entry.purpose)}</p>
    <code className="ds-transfer">{entry.input} → {entry.output}</code>
    <Experiment ui={ui} id={id}/>
    <code className="ds-formula">{entry.formula}</code>
    <p>{tr(lang,entry.detail)}</p>
    <Locate ui={ui} id={id}/>
    <code>{entry.source}</code>
    <Library ui={ui}/>
  </>
}
