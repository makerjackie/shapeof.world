import { useState } from 'react'
import { Tabs } from '~/components/experiences/world-kit'
import { RouteChange } from './RouteChange'
import { Range } from './Controls'
import { CoordinatesTable, SignedCells, Terms, vec, type Detail } from './DepthCells'
import { depthLinear, depthLinearOps, depthRoute, type DepthLinearOp } from './mini/depth'
import { expertName } from './depth'
import { Learn } from './Operators'
import { numeric } from './wire'

const paths:Record<DepthLinearOp,string>={
  engram:'Engram',attnHC:'mHC · A',qA:'Qₐ',qB:'Qᵦ',kv:'KV',globalKV:'KVᵍ',pool:'Pool',
  indexK:'Kⁱ',indexQ:'Qⁱ',indexWeight:'wⁱ',out:'Wₒ',expertHC:'mHC · E',
}
export function Projection({ui,d}:Detail) {
  const {line}=ui.copy
  const l=d.layer
  const groups=depthLinearOps(l)
  const [op,choose]=useState<DepthLinearOp>('qB')
  const [request,move]=useState(6)
  const g=groups.find(k=>k.op===op)??groups[0]
  const row=Math.min(g.rows-1,request)
  const entry=depthLinear(l,g.op,row)
  const {scale,gain,bias,linear,rotation:r,activation,output}=entry
  const stages:Record<DepthLinearOp,string>={
    engram:line('24 个值分别生成四把键和一个共享值。','Map 24 values to four keys and a shared value.'),
    attnHC:line('注意力子层的四路混合。','Mixing for the attention sublayer.'),
    expertHC:line('专家子层的四路混合。','Mixing for the expert sublayer.'),
    qA:line('把十二维输入压到六维并归一化。','Compress the twelve coordinates to six and normalize.'),
    qB:line('展开为十二个分量，末六个数成对旋转。','Expand to twelve coordinates. Rotate the final six in pairs.'),
    kv:line('局部向量先归一化，末六维再带上位置。','Normalize the local vector, then rotate the trailing six coordinates.'),
    globalKV:line('当前词对全局记录贡献的原始投影。','Current raw projection into the global bank.'),
    pool:line('控制两个相邻位置在这一维的混合比例。','Control the mix of two neighbours in this coordinate.'),
    indexK:line('完整组的索引键，旋转位置取组首。','Index key for a complete group, rotated at its first position.'),
    indexQ:line('两个索引头各有六个分量。','Each of two index heads has six coordinates.'),
    indexWeight:line('每个索引头的系数。','The weight for each index head.'),
    out:line('逆旋转后，把注意力结果写回十二维。','After inverse rotation, project the attention result back to twelve dimensions.'),
  }
  return <section className="ds-depth-projection">
    <div className="ds-chips">{groups.map(item=>
      <button type="button" key={item.op} data-linear={item.op} aria-pressed={item.op===g.op}
        onClick={()=>{choose(item.op);move(item.op==='qB'||item.op==='kv'?6:0)}}>
        {paths[item.op]}</button>)}</div>
    <p>{stages[g.op]}</p>
    <Range name={line('权重矩阵的行','Weight row')} value={row+1} min={1} max={g.rows} set={n=>move(n-1)} show={(row+1)+' / '+g.rows}/>
    <Terms key={g.op+row} ui={ui} inputs={entry.input} weights={entry.weights} terms={entry.terms}
      tag={paths[g.op]+' · '+g.rows+' × '+g.width}/>
    <code className="ds-depth-linear">{'Σ × scale × gain + b\n'+numeric(entry.sum,5)+' × '+numeric(scale,5)+' × '+numeric(gain,5)
      +' + ('+numeric(bias,5)+') ≈ '+numeric(linear,6)}</code>
    {r && <>
      <div className="ds-eval"><span>RoPE · p={r.position}, i={r.pair}</span><b>cos {numeric(r.cos,5)}</b></div>
      <code>{line('搭档行 ','Paired row ')}{r.otherRow+1}{' · '+numeric(r.other,5)+'\n'}{numeric(r.ownTerm,6)} + ({numeric(r.otherTerm,6)}) ≈ {numeric(output,6)}</code>
    </>}
    {activation==='sinkhorn'&&<p>{line('用全部 16 个分数共同归一化。这里显示第 '+(Math.floor((row-8)/4)+1)+' 路流入第 '+((row-8)%4+1)+' 路的系数。',
      'All 16 logits enter normalization. This entry mixes stream '+(Math.floor((row-8)/4)+1)+' into stream '+((row-8)%4+1)+'.')}</p>}
    {(activation==='post'||activation==='next')&&<p>{activation==='post'?'post = 2 × σ(x)':'pre′ = σ(x) + ε'}</p>}
    <div className="ds-eval"><span>{line('实际输出','Actual output')}</span><b data-scalar={output}>{numeric(output,7)}</b></div>
  </section>
}

function Router({ui,d}:Detail){
  const {copy:{line}}=ui
  const {gate}=d.layer
  const [trial,inspect]=useState(-1)
  const id=trial>=0?trial:d.projection.shared?gate.selected[0]:d.projection.id
  const route=depthRoute(d.layer,id)
  const ranks=gate.scores.map((v,i)=>v+gate.bias[i])
  const peak=Math.max(...ranks)
  const lo=Math.min(...ranks)
  return <section className="ds-depth-router">
    <p>{line('384 个路由分数逐行排布。金框是入选者。点一格或拖动编号，比较未入选的一行。',
      'Read 384 scores across rows. Gold borders mark selected experts. Pick a cell or move the slider to inspect any row.')}</p>
    <div aria-hidden="true" className="ds-depth-gate">
      {ranks.map((x,i)=><button type="button" key={i} tabIndex={-1} data-routed={gate.selected.includes(i)||undefined}
        aria-pressed={id===i} style={{backgroundColor:'rgba(105,220,207,'+(.09+.75*(x-lo)/(peak-lo||1))+')'}}
        title={'#'+i+' · '+numeric(x,5)} onClick={()=>inspect(i)}/>)}
    </div>
    <Range name={line('路由专家','Expert ID')} min={0} max={383} value={id} set={inspect} show={'#'+id}/>
    <div className="ds-eval"><span>{route.place<0?line('未入选','Not selected'):line('入选第 ','Selected rank ')+(route.place+1)}</span>
      <b>λ = {numeric(route.weight,6)}</b></div>
    <Terms ui={ui} key={id} inputs={d.layer.expertInput} weights={route.row} terms={route.terms} tag={'W · #'+id}/>
    <code>{'x = '+numeric(route.linear,6)+'\ns = √softplus(x) ≈ '+numeric(route.score,6)+'\ns + b = '+numeric(route.corrected,6)+'    b = '+numeric(route.bias,6)}</code>
    <small>{line('框内颜色按本层 s + b 的最小值到最大值缩放。只用 s 算系数，六个系数之和为 1.5。共享专家跳过路由，系数为 1。',
      'Cell intensity spans the local range of s + b. Only s sets mixture weights. They sum to 1.5. The shared expert bypasses routing with weight 1.')}</small>
  </section>
}

export function ExpertMath({ui,d}:Detail) {
  const {lab:{s},copy:{line},set}=ui
  const {projection:e,graph}=d
  const [path,pick]=useState<'w1'|'w3'|'w2'>('w1')
  const [i,choose]=useState(s.channel)
  const input=path==='w2'?e.weighted:e.input
  const weights=e[path][i]
  const names=['W₁','W₃','W₂']
  const tag=path==='w1'?names[0]:path==='w3'?names[1]:names[2]
  return <>
    {d.switches[s.layer]>0&&<RouteChange ui={ui} d={d} key={s.layer+'-'+e.id}/>}
    <div className="ds-chips ds-seven">{graph.branches.map(({id},branchRank)=>
      <button type="button" key={id} data-active-expert={id} onClick={()=>set({branchRank,shown:true})}
        aria-pressed={s.branchRank===branchRank}>{expertName(id)}</button>)}</div>
    <div className="ds-eval"><span>{e.shared?line('共享专家','Shared'):line('路由专家','Routed')+' #'+e.id}</span>
      <b>λ = {numeric(e.weight,6)}</b></div>
    {e.blocked!=null&&<p>{line('已把第 '+(e.blocked+1)+' 维的 SiLU 输出临时置零。只改变这一项，专家仍参与加权。','SiLU output '+(e.blocked+1)+' is zeroed before multiplication. This expert still participates.')}</p>}
    {e.muted&&<p>{line('临时关闭。下面保留实际算出的投影，写入合计前将它设为零。',
      'Muted. We keep the projection below for inspection and zero it before the sum.')}</p>}
    <Tabs label={line('专家投影','Expert projection')} value={path}
      tabs={[{id:'w1',label:'W₁ · Gate'},{id:'w3',label:'W₃ · Up'},{id:'w2',label:'W₂ · Down'}]}
      onChange={v=>pick(v as typeof path)}/>
    <Range name={line('矩阵行','Matrix row')} value={i+1} min={1} max={12} set={n=>choose(n-1)}/>
    <Terms ui={ui} key={tag+i+e.id} tag={tag+' · 12 × 12'} inputs={input} weights={weights}
      terms={weights.map((w,j)=>w*input[j])}/>
    {path!=='w2'?<>
      <h4>{line('两路相乘，再乘系数','Multiply both branches and then weight')}</h4>
      <code className="ds-explicit-gate">{'g = min(10, '+numeric(e.gate[i],5)+')\nu = clip('+numeric(e.up[i],5)+', −10, 10)\nSiLU(g) = '+numeric(e.silu[i],6)+(e.blocked===i?' → 0':'')+'\nh × u ≈ '+numeric(e.product[i],6)+'\nλ × h × u ≈ '+numeric(e.weighted[i],6)}</code>
      <SignedCells ui={ui} tag="SiLU" items={e.silu} value={i} select={choose}/>
      <small>{line('每格是一个 SiLU 输出。点任一维，把门值代入下面的激活曲线。','Each cell is a SiLU output. Pick one coordinate to inspect its gate on the activation curve.')}</small>
      <button type="button" className="ds-match ds-depth-silu" onClick={()=>{
        ui.set({channel:i});ui.explain('silu')
      }}>{line('在曲线上看第 '+(i+1)+' 维','Plot coordinate '+(i+1))}</button>
    </>:<>
      <p>{line('回投影的一行同时读取所有十二个经路由加权的内部值。','Each down-projection row reads all twelve weighted internal values.')}</p>
      <code>{'W₂ · h = '+numeric(e.projected[i],6)+'\n→ y['+(i+1)+'] = '+numeric(e.output[i],6)}</code>
    </>}
    <details><summary>{line('为什么是这六个？','Why these six?')} · 384 → 6</summary><Router ui={ui} d={d}/></details>
    <details><summary>{line('从门到写回','Gate to output')}</summary>
      <CoordinatesTable names={['Gate','SiLU','Up']} values={[e.gate,e.silu,e.up]} focus={i}/>
      <code>{'λ · h\n'+vec(e.weighted)+'\nW₂ · (λ · h)\n'+vec(e.projected)+'\nΣ · 6 + 1\n'+vec(d.layer.ffn)}</code>
    </details>
    <Learn ui={ui} ids={['route','expert','swiglu','silu','sum']}/>
  </>
}
