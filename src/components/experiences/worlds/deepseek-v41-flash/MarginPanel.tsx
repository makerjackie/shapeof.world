import { useState } from 'react'
import { ArrowLeft, CaretRight } from '@phosphor-icons/react'
import { CoordinatesTable, type Detail } from './DepthCells'
import { Range } from './Controls'
import { signedGap as sign, type LeaderGap } from './margin'
import { visible } from './model'
import { precise } from './signal/intervene'
import { numeric } from './wire'

export function GapEntry({ui,d}:Detail){
  const {line}=ui.copy
  const g=d.gap
  if(!g)return null
  return <button type="button" className="ds-inline ds-open-gap" onClick={()=>{
    ui.set({depth:3,margin:true,focus:false,channel:g.strongest,outputRow:g.b,shown:true})
    ui.close()
  }}>{line('拆解分差','Score gap')}<CaretRight/></button>
}

export function Reroute({ui,d}:Detail){
  const {line}=ui.copy
  const first=d.first
  if(!first)return null
  return <button type="button" className="ds-inline ds-first-switch" data-layer={first.id}
    data-incoming={first.incoming.join(',')} data-outgoing={first.outgoing.join(',')}
    onClick={()=>{
      ui.set({depth:2,layer:first.id,branchRank:first.slot,outputRow:-1,focus:false,shown:true})
      ui.close()
    }}>
    {line('首次换专家','First switch')} L{first.id}<CaretRight/>
  </button>
}

/** Per-term bars use a shared linear scale and a common zero.
 * The earlier gate and final H use different coordinate spaces. */
export function GapControls({ui,d,g}:Detail&{g:LeaderGap}){
  const {lab:{s},copy:{line},set}=ui
  const i=s.channel
  const max=Math.abs(g.terms[g.strongest])||1
  const show=(row:number)=>set({outputRow:row,margin:false,shown:true})
  return <>
    <div className="ds-leaders">
      {([ [g.b0,g.b1,g.b],[g.a0,g.a1,g.a] ] as const).map(([prev,now,row])=>
        <button key={row} type="button" data-row={row} data-before={prev.p} data-current={now.p}
          data-leading={now.id===d.current.choices[0].id||undefined} onClick={()=>show(row)}>
          <b>{visible(now.text)}</b> <span>{precise(prev.p)} → <strong>{precise(now.p)}</strong></span>
        </button>)}
    </div>
    <div className="ds-gap-bars" role="group" aria-label={line('12 项分别让分差改变多少','Twelve contributions to the score change')}>
      {g.terms.map((n,j)=>
        <button type="button" key={j} data-value={n} data-channel={j} aria-pressed={i===j} aria-label={'H'+(j+1)+'  '+sign(n,6)}
          onClick={()=>set({channel:j,shown:true})}>
          <span><i style={{height:48*Math.abs(n)/max+'%'}} data-negative={n<0||undefined}/></span>
          {j+1}
        </button>)}
    </div>
    <button type="button" className="ds-assembly ds-gap-equation" onClick={ui.open}
      data-start={g.start} data-end={g.end} data-shift={g.shift} data-focus={i}>
      <span><b>H{i+1}</b>　{numeric(g.state[i],3)} × {numeric(g.weights[i],3)} ≈ <strong>{sign(g.terms[i])}</strong></span>
      <CaretRight/>
    </button>
    <div className="ds-runline ds-gap-actions">
      <button type="button" className="ds-quiet ds-exit-gap" onClick={()=>show(g.b)}>
        <ArrowLeft/>{line('六个候选','All six')}
      </button>
      {d.first?<Reroute ui={ui} d={d}/>:<button type="button" className="ds-inline"
        onClick={()=>set({depth:1,shown:true})}>{line('看 40 层','All layers')}<CaretRight/></button>}
    </div>
    <p className="ds-support">{line('上排是概率。下图按正负标出每一项对分差的贡献。点算式可单独调回一个数。',
      'The top row shows probabilities. Bars give signed changes in score. Tap the equation to roll back a single coordinate.')}</p>
  </>
}

/** A local readout-only counterfactual. Intentionally scoped to this card.
 * It never alters the underlying run, sampling controls or previous routing. */
function Rollback({ui,d,g}:Detail&{g:LeaderGap}){
  const {lab:{s},copy:{line}}=ui
  const i=s.channel
  const [keep,setKeep]=useState(0)
  const h=d.before.hidden[i]+keep*g.state[i]
  const z=(row:number)=>d.current.logits[row]+(h-d.current.hidden[i])*d.current.readout[row][i]
  const margin=z(g.b)-z(g.a)
  const leader=margin>0?visible(g.b1.text):visible(g.a1.text)
  return <section className="ds-revert" data-margin={margin} data-h={h}>
    <p>{line('只把 H'+(i+1)+' 调回去，两词谁在前？','Roll back just H'+(i+1)+'. Which of the two leads?')}</p>
    <Range name={'H'+(i+1)} min={0} max={1} step={.01} value={keep} show={numeric(h,5)} set={setKeep}/>
    <div className="ds-eval"><span>{line('原值','Reference')} {numeric(d.before.hidden[i],4)}</span>
      <span>{line('当前','Now')} {numeric(d.current.hidden[i],4)}</span></div>
    <div className="ds-eval"><span>{line('两词分差','Pair gap')}</span>
      <b>{sign(margin,6)} · {margin===0?line('打平','Tie'):leader+line(' 在前',' leads')}</b></div>
    <small>{line('在最后一次归一化之后替换这一维。其余 11 个数和所有权重不动，只重算读出，关卡片即还原。',
      'Replace this coordinate after the final normalization. Keep the other eleven and all weights fixed. Only the readout changes. Close to reset.')}</small>
  </section>
}

export function GapFacts({ui,d,g}:Detail&{g:LeaderGap}){
  const {copy:{line},lab:{s}}=ui
  const i=s.channel
  const a=visible(g.a1.text), b=visible(g.b1.text)
  return <>
    <p>{line('原本排第一的是「'+a+'」。在现在的另五个词中，「'+b+'」分数最高。用后者减前者，正数表示「'+b+'」领先。',
      '“'+a+'” led in the reference run. “'+b+'” is now the strongest of the other five. A positive gap means “'+b+'” is ahead.')}</p>
    <table className="ds-data ds-gap-ledger">
      <thead><tr><th>logit</th><th>{line('原来','Before')}</th><th>{line('现在','Now')}</th></tr></thead>
      <tbody>{([[b,g.b0.logit,g.b1.logit],[a,g.a0.logit,g.a1.logit],['B − A',g.start,g.end]] as const)
        .map(([label,x,y],k)=><tr key={k} data-on={k===2||undefined}><th>{k===0?'B · ':k===1?'A · ':''}{label}</th>
          <td data-number={x}>{numeric(x,6)}</td><td data-number={y}>{numeric(y,6)}</td></tr>)}</tbody>
    </table>
    <p>{line('H 是送进词表头的 12 个数。每一维的变化乘上两词的固定权重差，就是这一维对分差的贡献。',
      'H is the 12-number input to the vocabulary head. Multiply each change by the fixed difference between the two word weights.')}</p>
    <code>{'ΔH'+(i+1)+' = '+numeric(d.current.hidden[i],6)+' − ('+numeric(d.before.hidden[i],6)+')\n'+
      'Wᴮ − Wᴬ = '+numeric(d.current.readout[g.b][i],6)+' − ('+numeric(d.current.readout[g.a][i],6)+')\n'+
      numeric(g.state[i],6)+' × ('+numeric(g.weights[i],6)+') ≈ '+sign(g.terms[i],6)}</code>
    <Rollback ui={ui} d={d} g={g} key={i}/>
    <div className="ds-eval"><span>{line('完整的 12 项','All 12 terms')}</span><b>Σ {sign(g.shift,6)}</b></div>
    <CoordinatesTable names={['ΔH','Wᴮ − Wᴬ',line('乘积','Product')]} values={[g.state,g.weights,g.terms]} focus={i}/>
    <code>{'Σ = '+sign(g.positive,6)+' '+sign(g.negative,6)+'\n'+sign(g.start,6)+' '+sign(g.shift,6)+' ≈ '+sign(g.end,6)}</code>
    <p>{line('只有最后这一步是线性的。H 的坐标和层内激活 G 属于不同向量。分差的变化可以这样逐项相加，概率还要让六个分数一起归一化。温度和种子都不会改写分差。',
      'This sum describes only the linear readout. H and the earlier gate G are different vectors. Probabilities depend on all six scores. Neither temperature nor seed changes the raw gap.')}</p>
    <Reroute ui={ui} d={d}/>
  </>
}
