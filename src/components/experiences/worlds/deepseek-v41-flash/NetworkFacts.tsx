import { ArrowRight } from '@phosphor-icons/react'
import { Range, Evidence } from './Controls'
import { networkParams } from './mini/network'
import { networkOps, type NetworkOp } from './mini/network-types'
import { pct, pretty, sum, visible } from './model'
import { Learn } from './Operators'
import { Matrix } from './Matrix'
import { MaskFacts } from './Mask'
import { pathLinks } from './pathFinder'
import { tr } from './pathway'
import type { Session } from './session'
import { operatorAt } from './walker'
import { equation, isAdditive, kinds, numeric, opNote, type Probe } from './wire'

type UI = {ui:Session}
type Read = UI & {a:Probe}
const vec=(v:readonly number[])=>v.map(x=>numeric(x,5)).join('  ')
const counts=networkParams

export function MiniBudget({ui}:UI) {
  const {copy:{line}}=ui
  return <>
    <p>{line('小网络用固定规则生成文字向量。只有输出层用自制短语拟合。加图时用局部亮度，本机实算，无整版检查点权重。',
      'Text vectors come from fixed rules. Only the readout fits original phrases. Pictures use local brightness. The browser runs this small model without checkpoint weights.')}</p>
    <code>{line('固定系数','Fixed')} · {pretty(counts.fixed)}{'\n'}
      {line('记忆表','Tables')} {counts.memory} · QKV {counts.projections}{'\n'}
      {line('路由','Router')} {counts.router} · {line('专家','Experts')} {counts.experts} · {line('图像','Image')} {counts.imageBasis}{'\n'}
      {line('每种语言另拟合','Fitted per language')} · {counts.fittedPerLanguage} = (12 + 1) × 6</code>
    <p>{line('图里的球可以是数值、编号或运算结果。固定矩阵与拟合权重可重复使用，激活、注意力和混合系数随输入重算。','Nodes can be values, identifiers or computed results. Weights persist across runs. Activations, attention and mixing factors depend on the input.')}</p>
  </>
}

function Jump({ui}:UI) {
  const {lab:{s,lang},go,copy:{line}}=ui
  return <details className="ds-op-list">
    <summary>{line('逐项进入 21 种运算','Explore all 21 operations')}</summary>
    <div className="ds-stations">{networkOps.map((op,i)=>
      <button type="button" key={op} data-operation={op} aria-pressed={s.at==='neurons'&&op===s.op}
        onClick={()=>go('neurons',{...operatorAt(op),shown:true})}>
        <span>{i+1} · {opNote(lang,op).title}</span><ArrowRight />
      </button>
    )}</div>
  </details>
}

export function FlowFacts({ui}:UI) {
  const {lab:{s,lang,step,point,flow,position,next,slots,input},onPick,copy:{line},w,go}=ui
  if (!point||!flow) return null
  const {attention:a,tag,op,value,ranks,active}=point
  const {title,text,operators}=opNote(lang,op)
  const selection=op!=='sample'?text:s.manual && s.choice>=0
    ? line('这里沿用你选择的编号。手选不会改变概率。','Your selected ID is carried forward. A manual choice leaves the probabilities intact.')
    : s.temp===0 ? line('温度为零，取最高分对应的编号。','At zero temperature, take the highest scoring ID.') : text
  const links=flow.links.filter(link=>link.to===s.point)
  const nextLinks=flow.links.filter(link=>link.from===s.point)
  const path=(index:number)=>flow.points[index].tag
  return <>
    <Evidence type="mini">{w.mini} · {visible(input.tokens[input.selected].text)} · #{position}</Evidence>
    <div className="ds-eval"><span>{title}</span><b>{tag}</b></div>
    <p>{selection}</p>
    <code>{links.length ? links.map(l=>path(l.from)).join(', ') : 'ID '+input.tokens[input.selected].id} → {tag}
      {nextLinks.length?' → '+nextLinks.map(l=>path(l.to)).join(' / '):' · '+visible(next.text)}</code>
    <code className="ds-values">{vec(value)}</code>
    <button type="button" className="ds-match" onClick={()=>onPick('module',s.point)}>
      {line('展开节点和连线','Open nodes and wires')} <ArrowRight/>
    </button>
    {a && <>
      <h4>{line('当前位置的查询、局部键和值','Query, local key and value here')}</h4>
      <code>Q · {vec(a.q)}{'\n'}K · {vec(a.k)}{'\n'}V · {vec(a.v)}</code>
      <details className="ds-attention-lines">
        <summary>{line('逐行查看注意力','Inspect attention rows')} · Σα = {sum(a.p).toFixed(6)}</summary>
        <p>{line('L 和 G 表示局部与全局。两条路径可能读到同一位置。点一行，查看计分。','L is local and G is global. Both paths can read the same position. Open a row to check its score.')}</p>
        <div className="ds-stations">{a.positions.map((p,i)=>{
          const global=i>=a.localCount
          const score=op==='encAttention'?'encScore':'decScore'
          return <button type="button" key={i} onClick={()=>go('neurons',{...operatorAt(score),keyRow:p,globalKey:global,shown:true})}>
            <span>{global?'G':'L'}{p+1} · {p<slots?line('图像序列','Image sequence'):visible(input.tokens[p-slots].text)}</span>
            <b>{pct(a.p[i])}</b><ArrowRight />
          </button>
        })}</div>
      </details>
    </>}
    {ranks && <table className="ds-data">
      <thead><tr><th>#</th><th>s</th><th>b</th><th>s + b</th><th>λ</th></tr></thead>
      <tbody>{ranks.map((r,i)=><tr key={i} data-on={active?.[i]}>
        <th scope="row">{i}</th><td>{numeric(step.gate.scores[i])}</td><td>{numeric(step.gate.bias[i])}</td>
        <td>{numeric(r)}</td><td>{active?.[i]?numeric(step.gate.weights[step.gate.selected.indexOf(i)]):'—'}</td>
      </tr>)}</tbody>
    </table>}
    {point.expert!=null && <p>{line('这里是加权后的分支输出，打开专家能看加权前的逐项乘法。','This is the weighted branch. Open the expert for the products before routing weights.')}</p>}
    <details>
      <summary>{line('进入这里的信号','Signals entering this step')}</summary>
      {links.map(link=><code key={link.from}>{path(link.from)} → {tag}{'\n'}{vec(link.value)}</code>)}
      {!links.length && <p>{line('左侧为当前词元编号。','The selected token ID enters from the left.')}</p>}
    </details>
    <Jump ui={ui}/>
    <h4>{line('对照完整模型的做法','How the full model works')}</h4>
    <Learn ui={ui} ids={operators}/>
  </>
}

/** All six rows stay in baseline order, so the chosen word never jumps while dragging. */
function Comparison({ui,a}:Read) {
  const {lab:{s,choices},copy:{line},set}=ui
  const gain=s.gain
  const chosen=a.affected
  if (!chosen || !a.roll) return null
  const original=a.base.edges[a.focus.edge]
  const change=(v:number)=>set({gain:v,shown:true},'weight',v/2)
  return <>
    <div className="ds-eval"><span>{line('只改当前一条','Only this wire')}</span>
      <b>{numeric(original.weight,5)} → {numeric(a.wire.weight,5)}</b>
    </div>
    <Range name={line('权重倍率','Weight')} value={gain} min={0} max={2} step={.01} show={'× '+gain.toFixed(2)} set={change}/>
    <div className="ds-chips">
      <button type="button" aria-pressed={gain===0} onClick={()=>change(0)}>{line('断开','Cut')}</button>
      <button type="button" aria-pressed={gain===1} onClick={()=>change(1)}>{line('还原','Reset')}</button>
      <button type="button" aria-pressed={gain===2} onClick={()=>change(2)}>{line('加倍','Double')}</button>
    </div>
    <table className="ds-data ds-before-after">
      <thead><tr><th>T {s.temp.toFixed(2)}</th><th>logit</th><th>{line('原概率','Before')}</th><th>{line('现概率','After')}</th></tr></thead>
      <tbody>{choices.map(c=>{
        const n=a.adjusted.find(x=>x.id===c.id)!
        return <tr key={c.id} data-on={c.id===chosen.id} data-word={c.id}>
          <th scope="row">{visible(c.text)}</th><td>{numeric(n.logit)}</td>
          <td data-best={c===choices[0]}>{pct(c.p)}</td><td data-best={n===a.adjusted[0]}>{pct(n.p)}</td>
        </tr>
      })}</tbody>
    </table>
    <div className="ds-eval">
      <span>{line('最高概率','Highest')} · {visible(a.adjusted[0].text)}</span>
      <b>{line('按种子抽取','Seeded draw')} · {visible(a.roll.text)}</b>
    </div>
    <p>{line('这一行的分数变了，六项概率要一起重算。下划线标出最高项，抽样也可能取到别的词。换线或离开微调时还原权重。','Changing one score recomputes all six probabilities. Underlines mark the top words. A draw can differ. Picking another wire or leaving this experiment restores the weights.')}</p>
  </>
}

function Sources({ui,a}:Read) {
  const {copy:{line},set}=ui
  const {net,focus,wire:e,incoming,read}=a
  if (!e || !a.target) return null
  const additive=isAdditive(a)
  const sumOfInputs=sum(incoming.map(i=>net.edges[i].term))
  const product=net.op==='expert' && e.kind==='product'
  return <section className="ds-inputs">
    <h4>{line('流向 ','Inputs to ')}{read(e.to,e.j)} · {incoming.length}</h4>
    <table className="ds-data ds-terms">
      <thead><tr><th>{line('来源','From')}</th><th>x</th><th>{line('系数','Factor')}</th><th>{line('结果','Result')}</th></tr></thead>
      <tbody>{incoming.map(i=>{
        const term=net.edges[i]
        const unary=term.kind==='selector'||term.kind==='activation'
        return <tr key={i} data-on={focus.edge===i}>
          <th scope="row"><button type="button" data-select-edge={i} aria-pressed={focus.edge===i}
            onClick={()=>{if(focus.edge!==i)set({edge:i,node:-1,gain:1,shown:true})}}>{read(term.from,term.i)}</button></th>
          <td>{numeric(net.columns[term.from].values[term.i],4)}</td>
          <td>{unary?'—':numeric(term.weight,4)}</td>
          <td>{numeric(term.term,4)}</td>
        </tr>
      })}</tbody>
    </table>
    {additive && <code>Σ = {numeric(sumOfInputs,8)} = {read(e.to,e.j)}</code>}
    {product && <p>{line('两条线分别展示同一次乘法的两个输入。乘积只取一次。','These wires show the two inputs to a single multiplication. Count the product once.')}</p>}
    {net.op==='head' && <p>{line('b 行把常数 1 乘偏置。每行独立取近似值，求和时使用未舍入的数。','The bias row multiplies a constant 1 by b. Displayed terms are rounded. The sum uses unrounded values.')}</p>}
  </section>
}

function Selectors({ui,a}:Read) {
  const {copy:{line},set}=ui
  const nodes=a.net.columns.flatMap((c,i)=>c.values.map((_,j)=>i*1000+j))
  const pick=(n:number)=>set({node:nodes[n],edge:-1,shown:true,gain:1},'node',n/nodes.length)
  return <section className="ds-selectors">
    <h4>{line('精确选点或选线','Choose a node or wire')}</h4>
    {nodes.length>1 && <Range name={line('节点','Node')} value={nodes.indexOf(a.focus.node)}
      max={nodes.length-1} min={0} show={a.read(a.current,a.row)} set={pick}/>}
    {a.net.edges.length>1 && <Range name={line('连线','Wire')} value={a.focus.edge}
      max={a.net.edges.length-1} min={0} show={(a.focus.edge+1)+' / '+a.net.edges.length}
      set={edge=>set({node:-1,edge,shown:true,gain:1},'edge',edge/a.net.edges.length)}/>}
    <code>{a.picked.tag} · {a.read(a.current,a.row)} = {numeric(a.picked.values[a.row],7)}</code>
  </section>
}

const formulas:Partial<Record<NetworkOp,string>>={
  encScore:'α = exp(score − maxScore) / sumExp',decScore:'α = exp(score − maxScore) / sumExp',
  router:'s = √softplus(W·x)\nλ = 1.5 · s / (s₁ + s₂ + ε)',
  expert:'Down = W₂ · (SiLU(Gate) ⊙ Up)',
  mix:'H = Norm(Dec + S + λ₁ E₁ + λ₂ E₂)\nNorm(x) = x / √(mean(x²)+10⁻²⁰)',
  head:'logitⱼ = Σᵢ Hᵢ wⱼᵢ + bⱼ',
  memory:'g = σ(signed)\nX = Norm(E + g · V)\nNorm(x) = x / √(mean(x²)+10⁻²⁰)',
}

export function WireFacts({ui}:UI) {
  const {lab:{s,wire:a,lang,position,input},w,copy:{line}}=ui
  if (!a) return null
  const {net,source,target,read,wire:e}=a
  const {params:p,facts:f,columns}=net
  const op=opNote(lang,s.op)
  const head=net.op==='head'
  const formula=formulas[net.op]
  const grouped=net.op==='encAttention' || net.op==='decAttention'
  // The selected wire can be in a different bank than the initial focus.
  const row=grouped ? source?.ids?.[e.i] : f.keyPosition
  const rowName=grouped ? source?.labels?.[e.i] : row==null ? '' : (net.op.endsWith('Q')?'Q':net.op.startsWith('global')||f.global?'G':'L')+(row+1)
  const links=ui.lab.intervention?[]:pathLinks(a,ui.lab.slots)
  return <>
    <Evidence type="mini">{w.mini} · {visible(input.tokens[input.selected].text)} · #{position}
      {net.layer!=null?' · mL'+net.layer:''}</Evidence>
    <div className="ds-eval"><span>{op.title}</span><b>{op.index+1} / 21</b></div>
    {source && target && <>
      <div className="ds-eval"><span>{tr(lang,kinds[e.kind])}</span><b>{read(e.from,e.i)} → {read(e.to,e.j)}</b></div>
      <code className="ds-equation">{equation(a,6)}{'\n'}{read(e.to,e.j)} = {numeric(target.values[e.j],7)}</code>
    </>}
    {!!links.length && <div className="ds-chips ds-upstream">{links.map(l=>
      <button type="button" key={l.label[1]} data-upstream={l.fields.op} onClick={()=>{
        ui.set(l.fields)
        ui.close()
      }}>{tr(lang,l.label)} <ArrowRight /></button>
    )}</div>}
    {ui.lab.intervention ? <MaskFacts ui={ui}/> : head && <Comparison ui={ui} a={a}/>}
    <Matrix ui={ui} a={a}/>
    {!!f.fallback && <p>{line('指定行没有入选，已改看这一路中权重最高的有效行。','That row is unavailable. The highest-weight valid row in this bank is shown.')}</p>}
    {row!=null && <>
      <code className="ds-row-key">{rowName} · {row<0 ? line('合并的多行','Multiple folded rows'):line('实际位置','Actual position')+' #'+row}</code>
      <small>{line('Q 为查询，L 为局部，G 为全局。行号从 1 起，# 后的索引从 0 起。','Q is the query. L is local and G global. Row labels start at 1. Indices after # start at 0.')}</small>
    </>}
    {formula && <code>{ui.lab.intervention && s.op==='expert' ? 'Down = W₂ · (M ⊙ SiLU(Gate) ⊙ Up)' : formula}</code>}
    <Selectors ui={ui} a={a}/>
    {!head && <Learn ui={ui} ids={op.operators}/>}
    <Sources ui={ui} a={a}/>
    <h4>{line('这次读取的系数','Coefficients used here')}</h4>
    <code>{p.fitted?line('拟合','Fitted'):net.op==='embedding'?line('规则生成','Generated'):line('固定','Fixed')} · {p.fixed+p.fitted} / {p.available||'—'}</code>
    <p>{line('分母为对应参数库大小。没有新增系数的运算沿用已有数值。混合视图再次列出三个参与的专家，不跨画面累加。','The denominator is the corresponding bank size. Some operations only reuse values. Mixing shows the three experts again. Counts overlap across views.')}</p>
    <details>
      <summary>{line('所有节点与中间值','Every node and intermediate value')}</summary>
      {columns.map(c=><code key={c.id}>{c.tag} · {c.id}{'\n'}{vec(c.values)}</code>)}
      <code>{Object.entries(f).map(([k,x])=>k+' = '+numeric(x,7)).join('\n')}</code>
      {f.folded>0 && <p>{line('折叠位置按注意力加权，保留组内完整的贡献和。','Folded positions keep the total contribution using an attention-weighted mean.')}</p>}
    </details>
    <Jump ui={ui}/>
    {head && <Learn ui={ui} ids={op.operators}/>}
  </>
}
