import { ArrowUUpLeft, CaretRight } from '@phosphor-icons/react'
import { Tabs } from '~/components/experiences/world-kit'
import type { NetworkOp } from './mini/network-types'
import { difference, pct, visible } from './model'
import type { Session } from './session'
import { numeric } from './wire'

type UI={ui:Session}

export function MuteControls({ui}:UI){
  const {lab:{wire:a,intervention:b},set,copy:{line}}=ui
  if(!a || b || a.net.op!=='expert')return null
  const id=a.net.facts.expert
  // Both operands of the product are indexed by output coordinate j, even
  // though Up reads the next coordinate of the input to this small expert.
  const j=a.wire.j
  const mask=(ablate:number)=>set({tiny:id,ablate,channel:j,edge:-1,node:3000+j,gain:1,shown:true})
  return <div className="ds-runline ds-suppress">
    <button className="ds-inline ds-mute-one" type="button" data-coordinate={j} onClick={()=>mask(j)}>
      {line('关掉第 ','Mute unit ')}{j+1}{line(' 维','')}
    </button>
    <button className="ds-inline ds-mute-all" type="button" onClick={()=>mask(-1)}>
      {line('关闭整个专家','Mute expert')}
    </button>
  </div>
}

export function MaskPath({ui}:UI){
  const {lab:{s,intervention:b},copy:{line},set,open}=ui
  if (!b) return null
  const best=b.before.choices[0]
  const next=b.after.choices.find(c=>c.id===best.id)!
  const choose=(op:NetworkOp)=>{
    if(s.op===op)return
    const row=b.coordinate<0?s.channel:b.coordinate
    set({op,edge:-1,node:op==='expert'?3000+row:op==='mix'?5000+row:b.before.head.columns[1].ids!.indexOf(best.id)+1000,shown:true})
  }
  return <>
    <div className="ds-runline ds-mask-path">
      <Tabs label={line('沿关闭后的信号查看','Follow this intervention')} value={s.op}
        tabs={[{id:'expert',label:line('专家','Expert')},{id:'mix',label:line('汇合','Mix')},{id:'head',label:line('读出','Head')}]}
        onChange={choose}/>
      <button type="button" className="ds-inline ds-revive" onClick={()=>set({ablate:-2,shown:true})}>
        <ArrowUUpLeft />{line('还原','Reset')}
      </button>
    </div>
    <button type="button" className="ds-assembly ds-mask-outcome" onClick={open}>
      <span>{visible(best.text)}</span><b>{pct(best.p)} → {pct(next.p)}</b><CaretRight/>
    </button>
  </>
}

export function MaskFacts({ui}:UI){
  const {lab:{s,intervention:b},copy:{line}}=ui
  if(!b)return null
  const {before:base,after:side,coordinate:k}=b
  const id=b.expert===8?line('共享专家','Shared expert'):'#'+b.expert
  const name=k<0?line('整支','All units'):line('第 '+(k+1)+' 维','Unit '+(k+1))
  const j=k<0?s.channel:k
  return <section className="ds-mask-comparison">
    <div className="ds-eval"><span>{line('临时关闭','Muted')} · {id} · {name}</span><b>λ = {numeric(b.weight,4)}</b></div>
    <p>{line('只在这个位置，把 SiLU 之后对应的输出乘零。名单、混合系数和参数不动。其余分支不会自动分走它的权重。',
      'At this position only, multiply the designated SiLU outputs by zero. Keep all parameters, routes and factors fixed. No weight is redistributed.')}</p>
    <code>M · SiLU → × Up → Down → Σ → H → z{'\n'}
      {line('观察第 '+(j+1)+' 维','Unit '+(j+1))}{'\n'}
      {['silu','product','down','contribution','sum','hidden'].map(key=>{
        const x=key as 'silu'|'product'|'down'|'contribution'|'sum'|'hidden'
        return key+'  '+numeric(base[x][j],5)+' → '+numeric(side[x][j],5)
      }).join('\n')}</code>
    <div className="ds-eval"><span>1 / RMS</span><b>{numeric(base.scale,5)} → {numeric(side.scale,5)}</b></div>
    <table className="ds-data ds-delta-table">
      <thead><tr><th>H</th><th>{line('原值','Before')}</th><th>{line('现值','After')}</th><th>Δ</th></tr></thead>
      <tbody>{base.hidden.map((x,i)=><tr key={i} data-on={!b.mask[i]}>
        <th scope="row">{i+1}</th><td>{numeric(x,4)}</td><td>{numeric(side.hidden[i],4)}</td>
        <td>{numeric(side.hidden[i]-x,4)}</td>
      </tr>)}</tbody>
    </table>
    <p>{line('十二维共用同一个归一化乘数。即使只关一维，别的分量也可能跟着变。',
      'The twelve coordinates share one normalization factor. Even masking one coordinate can change the others.')}</p>
    <code>‖ΔH‖₂ = {numeric(difference(side.hidden,base.hidden),7)}</code>
    <table className="ds-data ds-mask-probs">
      <thead><tr><th>T {b.temperature.toFixed(2)}</th><th>{line('原概率','Before')}</th><th>{line('现概率','After')}</th><th>Δ logit</th></tr></thead>
      <tbody>{base.choices.map((c,i)=>{
        const d=side.choices.find(v=>v.id===c.id)!
        return <tr key={c.id} data-on={d===side.choices[0]}>
          <th scope="row">{visible(c.text)}</th>
          <td data-best={i===0}>{pct(c.p)}</td><td data-best={d===side.choices[0]}>{pct(d.p)}</td>
          <td>{numeric(d.logit-c.logit,4)}</td>
        </tr>
      })}</tbody>
    </table>
    <div className="ds-eval"><span>{line('同种子抽样','Same seed')} · {b.seed}</span>
      <b>{visible(base.draw.text)} → {visible(side.draw.text)}</b>
    </div>
    <small>{line('下划线标出概率最高的词。这里按同一随机数抽两次，忽略手选。关闭实验不写入后续生成。',
      'Underlines mark the leaders. Both draws use the same random number, ignoring manual choices. This experiment leaves future generation unchanged.')}</small>
  </section>
}
