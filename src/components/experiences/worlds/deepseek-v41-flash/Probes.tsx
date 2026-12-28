import { useState } from 'react'
import { Range } from './Controls'
import { activate, locality, rmsNorm, rotation, sinkhorn, type Activation } from './evidence/operations'
import type { OperatorId } from './evidence/operators'
import { pretty } from './model'
import { DRAFT } from './pathway'
import type { Session } from './session'
import { numeric } from './wire'

type UI = { ui:Session }
const row = (v:readonly number[], precision=3) => v.map(x=>numeric(x,precision)).join('  ')

function Transfer({ui,kind}:UI & {kind:Activation}) {
  const {copy:{line},lab:{wire,depth,s}} = ui
  const expert = wire?.net.op==='expert' ? wire : null
  const coord = depth?s.channel:expert?.wire?.j ?? 0
  const liveX = (kind==='silu'?depth?.projection.clampedGate:depth?.projection.gate)?.[coord] ??
    expert?.net.columns.find(c=>c.id==='gate')?.values[coord]
  const liveV = depth?.projection.up[coord]??expert?.net.columns.find(c=>c.id==='up')?.values[coord]
  const seeded = liveX != null && (kind==='silu' || kind==='swiglu')
  const [x,setX] = useState(seeded ? liveX : -1)
  const [v,setV] = useState(seeded && liveV!=null ? liveV : 1.5)
  const sw = kind==='swiglu'
  const extent = Math.max(sw?14:5,Math.ceil(Math.abs(x)))
  const points = Array.from({length:181},(_,i)=>{
    const t = extent*(i/90-1)
    return [t,activate(kind,t,v)]
  })
  const low = Math.min(-.5,...points.map(p=>p[1]))
  const high = Math.max(.5,...points.map(p=>p[1]))
  const u = (a:number) => 25+142*(1+a/extent)
  const h = (a:number) => 132-117*(a-low)/(high-low)
  const y = activate(kind,x,v)
  return <section className="ds-probe" data-probe="transfer">
    <div className="ds-eval"><span>{line('拖动输入','Vary the input')}</span> <b>f({numeric(x)}) = {numeric(y,5)}</b></div>
    {kind==='route' && <small>{line('x 是一个专家的投影分数除以门控温度。纵轴是原分，未加挑选偏置，也未按入选者归一化。','Here x is one expert’s projection divided by gate temperature. The curve shows its score before selection bias or normalization.')}</small>}
    <svg viewBox="0 0 334 155" aria-hidden="true" className="ds-graph">
      <path className="ds-grid" d={'M25 '+h(0)+' H309 M167 6 V138'}/>
      <text x="25" y="151" textAnchor="middle">−{extent}</text>
      <text x="167" y="151" textAnchor="middle">0</text>
      <text x="309" y="151" textAnchor="middle">+{extent}</text>
      <text x="324" y={h(0)+4}>x</text>
      <text x="5" y="13">{numeric(high,1)}</text>
      {sw && <line x1={u(10)} x2={u(10)} y1="12" y2="134" className="ds-guide" />}
      <polyline className="ds-curve" points={points.map(p=>u(p[0])+','+h(p[1])).join(' ')}/>
      <path className="ds-guide" d={'M167 '+h(y)+' H'+u(x)+' V'+h(0)}/>
      <circle cx={u(x)} cy={h(y)} r={5.5} />
    </svg>
    <Range name={line('输入 x','Input x')} min={-extent} max={extent} value={x} set={setX} step={.01} show={numeric(x)}/>
    {sw && <Range name={line('内容 v','Value v')} min={-14} max={14} value={v} set={setV} step={.01} show={numeric(v)} />}
    {kind==='silu' && <code>{numeric(x,5)} × {numeric(activate('sigmoid',x),5)} ≈ {numeric(y,5)}</code>}
    {sw && <small>{line('竖虚线是门分支的上限 10。内容分支限制在 −10 到 10。','The dashed line caps the gate at 10. The value is clipped to [−10, 10].')}</small>}
    {seeded && <button type="button" className="ds-match" onClick={()=>{setX(liveX);setV(liveV??1)}}>
      {line('代入微型专家的第 ','Use mini expert coordinate ')}{coord+1}{line(' 维','')}
    </button>}
  </section>
}

// At the slow end of YaRN, a fixed 6-place rate can double the angle.
function angular(value:number) {
  return !value?'0':value<.001 ? value.toExponential(5) : String(Number(value.toPrecision(7)))
}
function Phase({ui}:UI) {
  const {copy:{line},lab:{s,position}}=ui
  const draft = ui.lab.unit===DRAFT && ui.topic==='rope'
  const from = draft ? 0 : s.layer
  const [layer,choose] = useState(from)
  const [pos,move] = useState(position)
  const [pair,change] = useState(10)
  const [wide,span] = useState(position>256)
  const {theta,angularFrequency,radians,cos,sin} = rotation(layer,pos,pair)
  const x = 81+59*cos, y = 77-59*sin
  return <section className="ds-probe" data-probe="phase">
    <div className="ds-eval"><span>{line('给单位向量加上位置','Rotate a unit vector')}</span><b>θ = {theta}</b></div>
    <svg viewBox="0 0 330 155" aria-hidden="true" className="ds-graph">
      <path className="ds-grid" d="M10 77 H152 M81 7 V147" />
      <circle cx="81" cy="77" r="59" className="ds-ring" />
      <path className="ds-guide" d={'M81 '+y+' H'+x+' V77'}/>
      <line className="ds-curve" x1="81" y1="77" x2={x} y2={y}/>
      <circle cx={140} cy={77} r={3.3} className="ds-home-dot"/>
      <circle cx={x} cy={y} r={5} />
      <text x="167" y="33">[ 1 , 0 ]</text>
      <text x="167" y="58">φ = {radians>=10 ? numeric(radians,3) : angular(radians)} rad</text>
      <text className="ds-xy" x="167" y="90">u = {numeric(cos,5)}</text>
      <text className="ds-xy" x="167" y="113">v = {numeric(sin,5)}</text>
      <text x="167" y="138">u² + v² = 1</text>
    </svg>
    <Range name={line('位置 p','Position p')} min={0} max={wide?1048575:256} value={pos} set={move}/>
    <Range name={line('通道对 i','Pair i')} min={0} max={31} value={pair} set={change}/>
    <Range name={line('主干层','Backbone layer')} min={0} max={39} value={layer} show={'L'+layer} set={choose}/>
    {draft && <small>{line('三个草稿层都使用基础频率。这里以同频的 L0 为起点。','The three draft layers use base frequencies. Start with L0, which uses the same frequencies.')}</small>}
    <div className="ds-chips">
      <button type="button" aria-pressed={wide} onClick={()=>{if(wide)move(Math.min(pos,256));span(!wide)}}>
        {wide?line('放大前 257 位','Zoom to 0–256'):line('拉到最长上下文','Use full context')}
      </button>
      <button type="button" onClick={()=>{move(position);span(position>256);choose(from)}}>{line('回到所选词','Use token position')}</button>
    </div>
    <small>{line('从零计数。每前进一位，转过 ','Zero-based. Each position advances ')}
      <span data-frequency>{angular(angularFrequency)}</span> rad · {layer<2?line('基础频率','Base frequencies'):'YaRN'}</small>
  </section>
}

function WindowSize({ui}:UI) {
  const {lab:{s},copy:{line}}=ui
  const [n,setN] = useState(129)
  const [layer,setLayer]=useState(s.layer)
  const [wide,span] = useState(false)
  const data=locality(layer,n-1)
  return <section className="ds-probe" data-probe="window">
    <div className="ds-eval"><span>{line('第几次写入？','Write number')}</span><b>{pretty(n)} → {line('槽位 ','slot ')}{data.slot}</b></div>
    <span className="ds-window" aria-hidden="true">{Array.from({length:128},(_,i)=>
      <i key={i} data-full={i<data.local} data-current={i===data.slot}/>
    )}</span>
    <Range name={line('已读长度','Tokens')} min={1} max={wide?1048576:260} value={n} set={setN}/>
    <Range name={line('所在层','Layer')} min={0} max={39} value={layer} show={'L'+layer} set={setLayer}/>
    <div className="ds-chips">
      {[127,128,129].map(x=><button type="button" key={x} aria-pressed={n===x} onClick={()=>{setN(x);span(false)}}>{x}</button>)}
      <button type="button" onClick={()=>{setN(1048576);span(true)}}>1,048,576</button>
    </div>
    <code>{'Local ['+data.left+', '+(n-1)+']  ·  '+data.local+' / 128\n'}
      {data.ratio ? 'Global  '+pretty(data.groups)+' → ≤ '+data.global+'\n' : 'Global  —\n'}
      {layer>=20?'Pool ≤ '+pretty(data.candidatePositions)+'\n':''}
      {line('本序列全局 KV 净载荷','Global KV per sequence')} ≈ {pretty(data.globalBytes)} B</code>
    <small>{line('每行 16 格，金色是刚写入的物理槽。四个全局库按完整记录计算，含主 KV、索引键及缩放。选位名单、候选掩码、局部滑窗和工作区另计。',
      'Sixteen cells per row. Gold marks the newest slot. Count complete records in four global banks including main KV, index keys and scales. Exclude selected IDs, candidate masks, local windows and workspaces.')}</small>
  </section>
}

function Balance({ui}:UI) {
  const {copy:{line}}=ui
  const [round,change]=useState(1)
  const [x,set]=useState(4)
  const logits=[x,1,1.5,1, 2,0,-2,1, 3,-1,0,1, 2,0,-1,2]
  const {rows,cols,matrix}=sinkhorn(logits,round)
  return <section className="ds-probe" data-probe="balance">
    <div className="ds-eval">{line('四路混合','Mix four streams')}<b>{line('金色为行列和','Sums in gold')}</b></div>
    <table className="ds-matrix">
      <tbody>{rows.map((y,i)=><tr key={i}>
        {matrix.slice(4*i,4*i+4).map((v,j)=><td key={j} style={{background:'rgba(62,207,192,'+v*.73+')'}}>{v.toFixed(3)}</td>)}
        <th scope="row">{y.toFixed(3)}</th>
      </tr>)}<tr>{cols.map((v,i)=><th key={i} scope="col">{v.toFixed(3)}</th>)}<td>Σ</td></tr></tbody>
    </table>
    <Range name={line('迭代轮数','Rounds')} min={1} max={20} value={round} set={change}/>
    <Range name={line('输入 M₁₁','Input M₁₁')} min={-8} max={8} value={x} step={.1} set={set} show={numeric(x,1)}/>
    <details><summary>{line('输入的 4 × 4 矩阵','Input matrix')}</summary>
      <code>{rows.map((_,i)=>row(logits.slice(i*4,i*4+4),1)).join('\n')}</code>
    </details>
  </section>
}

function Normalization({ui}:UI) {
  const {copy:{line}}=ui
  const [x,set]=useState(-2)
  const values=[x,1,2,-.5]
  const {rms,output}=rmsNorm(values)
  return <section className="ds-probe" data-probe="norm">
    <div className="ds-eval"><span>γ = 1</span><b>RMS ≈ {numeric(rms,5)}</b></div>
    <Range name={line('第 1 维','Input 1')} min={-8} max={8} value={x} step={.1} set={set} show={numeric(x,1)}/>
    <code>{row(values)}{'\n↓ ÷ '}{numeric(rms,5)}{'\n'}{row(output,4)}</code>
    <small>{line('第一个数的绝对值会影响四个输出。只翻转符号，只有第一维跟着变。','Changing the magnitude affects all four outputs. Flipping just the sign changes only the first.')}</small>
  </section>
}

function Competition({ui,empty}:UI & {empty:boolean}) {
  const {copy:{line}}=ui
  const [x,set]=useState(1)
  const scores=empty?[2,0,-1,x]:[2,0,-1].map((y,i)=>i===0?x:y)
  const exp=scores.map(v=>Math.exp(v))
  const total=exp.reduce((a,b)=>a+b,0)
  return <section className="ds-probe" data-probe="competition">
    {scores.map((a,i)=><div className="ds-proportion" key={i}>
      <span>{i===3?'sink':'x'+(i+1)} = {numeric(a,1)}</span>
      <span><i style={{width:(100*exp[i]/total)+'%'}}/></span>
      <b>{(100*exp[i]/total).toFixed(2)}%</b>
    </div>)}
    <Range name={empty?'sink':line('分数 1','Score 1')} min={-6} max={6} step={.1} value={x} show={numeric(x,1)} set={set}/>
    {empty && <small>{line('实际读到的三路合计 ','Total used by the three values ')}{(100-100*exp[3]/total).toFixed(2)}%</small>}
  </section>
}

export function Experiment({ui,id}:UI & {id:OperatorId}) {
  const {copy:{line}}=ui
  const chart = ()=>{
    switch(id) {
      case 'sigmoid': case 'silu': case 'swiglu': case 'softplus': case 'gelu': case 'relu': case 'route':
        return <Transfer key={id} kind={id} ui={ui}/>
      case 'rope': case 'yarn': return <Phase ui={ui}/>
      case 'mhc': case 'sinkhorn': return <Balance ui={ui}/>
      case 'window': case 'precision': case 'candidate': case 'global': return <WindowSize ui={ui}/>
      case 'rms': return <Normalization ui={ui}/>
      case 'sink': case 'attend': case 'softmax': return <Competition ui={ui} empty={id!=='softmax'}/>
      default:return null
    }
  }
  const panel=chart()
  return panel && <div className="ds-trial">
    <small>{line('按公开公式演算 · 示例输入','Worked formula · example values')}</small>{panel}
  </div>
}
