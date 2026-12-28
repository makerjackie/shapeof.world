import { useState } from 'react'
import { CaretRight, ArrowRight } from '@phosphor-icons/react'
import { Tabs } from '~/components/experiences/world-kit'
import { Evidence, Range } from './Controls'
import { GapEntry, GapFacts, Reroute } from './MarginPanel'
import { AttentionMath, TokenStrip } from './DepthAttention'
import { CoordinatesTable, LayerControl, norm2, vec, type Detail } from './DepthCells'
import { SignalFacts } from './signal/SignalFacts'
import { DepthScan } from './DepthScan'
import { ExpertMath, Projection } from './DepthWeights'
import { depthCounts } from './mini/depth'
import { expertName } from './depth'
import { difference, pct, pretty, visible } from './model'
import { Learn } from './Operators'
import { numeric } from './wire'

export type Page='wire'|'layers'|'attention'|'experts'|'output'|'effects'
type Pages={page:Page;change:(value:Page)=>void}

export function Method({ui,d}:Detail){
  const {copy:{line}}=ui
  const counts=depthCounts(d.current.position)
  const here=counts.layers[d.layer.id]
  return <>
    <Evidence type="mini">{line('40 层微型实算 · 仅文字','40-layer miniature · text only')}</Evidence>
    <p>{line('这是一个独立的窄网络。沿用公开的层序、四路残差、全局共享关系和 384 选 6 加共享专家。每层只有一个 12 维注意力头。完整模型的隐藏宽度为 5120，有 64 个头。',
      'This separate narrow network follows the published layer order, four residual streams, memory sharing and six of 384 plus a shared expert. It uses one 12D attention head. The full model has width 5,120 and 64 heads.')}</p>
    <p>{line('局部窗口上限仍为 128。全局最多选 3 项，候选缩为 3 个双位置块。L1 和 L14 用可核验的行号读取合成数值。所有文字位置依次按完整 40 层计算。图片仅在两层实验中参与计算。',
      'The local window is capped at 128. The global branch uses up to three entries and three candidate blocks of two positions. L1 and L14 use verified row addresses with synthetic values. Every text position gets all 40 layers. Only the two-layer experiment includes pictures.')}</p>
    <p>{line('入口的两层显微镜和这里分别拟合词表头。每种语言各用 17 个自制短例，包含展示的上下文，只有六个候选。两处结果可以不同。它们都不能给出完整检查点的真实回答。',
      'The opening two-layer miniature and this network have separately fitted heads. Each uses 17 short examples per language, including the displayed contexts, with six possible outputs. They can disagree. Neither provides a real checkpoint prediction.')}</p>
    <div className="ds-eval"><span>{line('当前词元用到的教学系数','Coefficients used at this token')}</span><b>{pretty(counts.total)}</b></div>
    <code>{'E '+counts.embedding+' + Enc '+pretty(counts.encoder)+' + Dec '+pretty(counts.decoder)+' + Head '+counts.readout+'\n'}
      {'L'+here.id+' · '+pretty(here.total)+'\n'}
      {'mHC '+here.mhc+' · Attn '+here.attention+' · KVᵍ '+here.global+' · Index '+here.index+
      '\nEngram '+here.memory+' · Gate '+here.router+' · 7 × '+here.expert+' = '+here.experts}</code>
    <p>{line('只计当前文字位置实际用到的矩阵、偏置、嵌入和查表行。含 72 个拟合系数。公式常数、缓存、前面位置和没入选的专家不计。关支路时先计算再置零，计数相同。',
      'Count only the matrices, biases, embedding and table entries used at this token, including 72 fitted weights. Skip formula constants, caches, other positions and inactive experts. A muted branch is evaluated before zeroing, so the count stays the same.')}</p>
  </>
}

function Channels({ui,d}:Detail){
  const {copy:{line},lab:{s}}=ui
  const l=d.layer
  const [expert,kind]=useState(false)
  const [c,pick]=useState(s.channel)
  const mix=expert?l.expertHC:l.attnHC
  const branch=expert?l.ffn:l.attention.projection
  const grid=Array.from({length:4},(_,k)=>mix.matrix.slice(4*k,4*k+4))
  return <section className="ds-depth-hc">
    <Tabs label={line('子层','Sublayer')} value={expert?'b':'a'} onChange={v=>kind(v==='b')}
      tabs={[{id:'a',label:line('注意力','Attention')},{id:'b',label:line('专家','Experts')}]}/>
    <Range name={line('分量','Coordinate')} min={1} max={12} value={c+1} set={n=>pick(n-1)}/>
    <p>{line('沿用上一步的 pre 取出一个输入。把四路按矩阵重新混合，加上 post 控制的分支，再用新系数 pre′ 读出。',
      'Read with the inherited pre. Mix the four streams by the matrix, add the branch scaled by post, then read using the new pre′.')}</p>
    <code>{'pre   '+vec(mix.pre)+'\npost  '+vec(mix.post)+'\npre′  '+vec(mix.next)+'\nBranch = '+numeric(branch[c],6)}</code>
    <div className="ds-hc-grid">{grid.flat().map((n,i)=>
      <span key={i} style={{background:'rgba(77,219,191,'+(.06+n*.62)+')'}}>{n.toFixed(4)}</span>)}</div>
    <small>{line('每行是一条来源流，每列是一条接收流。行列和经过 20 轮归一化。',
      'Rows are sources, columns are destinations. Row and column normalization runs for 20 rounds.')}</small>
    <CoordinatesTable names={[line('原始','Input'),line('混合','Mixed'),line('写回','Written')]}
      values={[mix.streams,mix.residual,mix.written].map(group=>group.map(v=>v[c]))}/>
    <code>{'pre · x = '+numeric(mix.read[c],6)+'\npre′ · x′ = '+numeric(mix.nextRead[c],6)}</code>
    <Learn ui={ui} ids={['mhc','sinkhorn','rms','sigmoid']}/>
  </section>
}

function Trajectory({ui,d,change}:Detail&Pages){
  const {copy:{line},lab:{s},set,go}=ui
  const {layer:l,current,before,different}=d
  const values=different?d.deltas:d.outputs.map(norm2)
  const peak=Math.max(...values)
  const m=l.memory
  return <>
    <div className="ds-eval">
      <span>{line('层输出','Layer output')} · L{l.id}</span>
      <b>{different?'‖Δ‖':'‖x‖'} = {numeric(values[l.id],5)}</b>
    </div>
    <div className="ds-depth-profile" aria-label={line('四十层的向量长度','Vector norms across 40 layers')}>
      {values.map((v,i)=><button key={i} type="button" aria-label={'L'+i+' · '+numeric(v,4)} aria-pressed={i===l.id}
        onClick={()=>set({layer:i,shown:true})}><i style={{height:(peak?v/peak*100:0)+'%'}}/></button>)}
    </div>
    <div className="ds-eval"><small>L0</small><small>L19 | L20</small><small>L39</small></div>
    <p>{different?
      line('条高是本层十二个差值的欧氏长度。最高在 L'+d.peak+'，有 '+d.changed+' 层的专家名单改变。',
        'Bar height is the length of the 12D difference. The peak is L'+d.peak+'. '+d.changed+' layers changed their expert sets.'):
      line('每条代表该层读出向量的欧氏长度，上限为本次最大值。点任意一条，逐维对照。',
        'Bar heights are vector lengths, scaled to this pass’s maximum. Select a bar to see individual coordinates.')}</p>
    {different&&<div className="ds-runline"><GapEntry ui={ui} d={d}/><Reroute ui={ui} d={d}/></div>}
    {d.other&&<code>{'ΔE = '+numeric(difference(current.embedding,before.embedding),6)+'\nΔH = '+numeric(difference(current.hidden,before.hidden),6)}</code>}
    <div className="ds-eval"><span>ID {current.token} · #{current.position}</span><b>{l.kind}{m?' · Engram':''}</b></div>
    <TokenStrip ui={ui} d={d}/>
    <small>{line('位置从 0 起。更换位置后只计算左边到这里，会清除当前对照。',
      'Positions start at zero. Switching positions keeps only the causal prefix and clears the comparison.')}</small>
    <CoordinatesTable names={[line('输入','Input'),line('注意后','Post-attn'),line('输出','Output')]}
      values={[l.input,l.afterAttention,l.output]}/>
    {different && <details className="ds-depth-change">
      <summary>{line('同层前后差异','Layer comparison')}</summary>
      <CoordinatesTable names={[line('对照','Reference'),line('当前','Current'),'Δ']}
        values={[before.layers[l.id].output,l.output,d.differences![l.id]]}/>
      <code>{line('对照','Reference')+' · '+before.layers[l.id].gate.selected.join(', ')+'\n'+
        line('当前','Current')+' · '+l.gate.selected.join(', ')}</code>
    </details>}
    {m&&<details className="ds-depth-memory">
      <summary>Engram · {line('24 个地址','24 addresses')}</summary>
      <Evidence type="verified">{line('可核对行号','Verified addresses')}</Evidence>
      <code>{[2,3,4].map((n,k)=>n+'-gram\n'+m.rows.slice(k*8,(k+1)*8).join('  ')).join('\n')}</code>
      <Evidence type="mini">{line('合成的表值与四个门','Synthetic values and four gates')}</Evidence>
      <code>{vec(m.values)+'\nσ · '+vec(m.gates)}</code>
      <Learn ui={ui} ids={['engramHash','engram','sigmoid']}/>
    </details>}
    <details className="ds-depth-streams"><summary>{line('四路怎么写回？','How do the four streams mix?')} · mHC</summary>
      <Channels ui={ui} d={d}/></details>
    <details className="ds-depth-ledger"><summary>{line('逐行看矩阵与乘法','Inspect matrix rows and products')}</summary>
      <Projection ui={ui} d={d}/></details>
    <div className="ds-chips">
      <button type="button" onClick={()=>change('effects')}>{line('看 280 次干预','Test 280 changes')}<CaretRight/></button>
      <button type="button" onClick={()=>go('board',{layer:s.layer,unit:-1,part:0,shown:true})}>
        {line('核对公开结构','Full architecture')} · L{l.id} <ArrowRight/></button>
    </div>
  </>
}

function Output({ui,d}:Detail){
  const {lab:{s},copy:{line},set}=ui
  const {current:r,before,initial,index,winner,head,different}=d
  const terms=r.terms[index]
  return <>
    {d.graph.comparison?<GapFacts ui={ui} d={d} g={d.graph.comparison}/>:different&&<GapEntry ui={ui} d={d}/>}
    <div className="ds-eval"><span>{line('首选','Top')} {visible(r.choices[0].text)}</span>
      <b>{line('抽到 ','Draw ')}{visible(r.draw.text)}</b></div>
    <Range name={line('温度','Temperature')} min={0} max={2} step={.01} value={s.temp} show={s.temp.toFixed(2)}
      set={temp=>set({temp,choice:-1,manual:false},'depth-temperature',temp/2)}/>
    <div className="ds-seed">
      <label>{line('种子','Seed')} <input type="number" min={0} max={4294967295} value={s.seed}
        onFocus={e=>e.currentTarget.select()} onChange={e=>set({seed:Math.min(4294967295,Math.max(0,
          Math.floor(e.currentTarget.valueAsNumber||0))),choice:-1,manual:false},'depth-seed')}/></label>
      <button type="button" className="ds-match" onClick={()=>set({seed:(s.seed+1)>>>0,choice:-1,manual:false})}>{line('换种子','New seed')}</button>
    </div>
    <table className="ds-data ds-depth-candidates">
      <thead><tr><th>{line('候选','Word')}</th><th>z</th>{different&&<th>{line('对照','Ref.')}</th>}<th>p</th></tr></thead>
      <tbody>{head.map(({candidate:c},i)=><tr key={c.id} data-on={index===i} data-logit={c.logit} data-probability={c.p}>
        <th scope="row"><button type="button" onClick={()=>set({outputRow:i,depth:3,margin:false,shown:true})}>{visible(c.text)}</button></th>
        <td>{numeric(c.logit,4)}</td>
        {different&&<td>{pct(before.choices.find(t=>t.id===c.id)!.p)}</td>}<td>{pct(c.p)}</td>
      </tr>)}</tbody>
    </table>
    <small>{line('点词查看它的 12 个乘积。改变温度和种子只影响抽样环节。',
      'Pick a word to trace twelve products. Temperature and seed affect only the sampling stage.')}</small>
    <div className="ds-eval"><span>{visible(winner.text)} · ID {winner.id}</span><b>{different?pct(initial.p)+' → ':''}{pct(winner.p)}</b></div>
    <code>{'H = L39 × '+numeric(r.scale,6)+'\nz = Σ Hᵢ wᵢ = '+numeric(winner.logit,6)}</code>
    <CoordinatesTable names={['H','w','H × w']} values={[r.hidden,r.readout[index],terms]} focus={s.channel}/>
    <Learn ui={ui} ids={['collapse','rms','head','softmax','sample']}/>
    <p>{line('词表头没有偏置。温度为零时，最高分的概率为 1。手选候选只决定下一轮接入哪个 ID。','The head has no bias. At temperature zero the highest score gets probability one. A manual selection controls which ID to append.')}</p>
  </>
}

export function DepthFacts(props:Detail&Pages){
  const {ui,d,change,page}=props
  const {copy:{line},lab:{s}}=ui
  const here=visible(ui.lab.input.tokens[ui.lab.input.selected].text)
  return <>
    <Evidence type="mini">{line('独立微型网络 · 40 层 · 12 维 · 仅文字','Separate miniature · 40 layers · 12D · text')}</Evidence>
    <div className="ds-chips ds-depth-pages">
      {ui.lab.signal && <button type="button" data-page="wire" aria-pressed={page==='wire'} onClick={()=>change('wire')}>{line('连线','Wire')}</button>}
      {([['layers',line('层间','Path')],['attention',line('注意力','Attention')],['experts',line('专家','Expert')],
        ['output',line('读出','Head')],['effects',line('干预图','Effects')]] as const).map(([key,name])=>
        <button key={key} type="button" aria-pressed={page===key} data-page={key} onClick={()=>change(key)}>{name}</button>
      )}
    </div>
    <div className="ds-eval ds-depth-active"><span>{here} · #{d.current.position}</span><b>{page==='effects'? '40 × 7 × 12':
      page==='output'?'H → 6':'L'+s.layer+' · '+d.layer.kind+(page==='experts'?' · '+expertName(d.branch.id):'')}</b></div>
    {page!=='effects' && d.different && <small>{d.other?
      line('对照为另一句相同 ID 的位置。','Reference is the other context for the same ID.'):
      line('已关闭 ','Muted ')+ 'L'+d.cutLayer+' '+expertName(d.current.muted!.expert)+(s.ablate>=0?' · SiLU['+(s.ablate+1)+']':'')}</small>}
    {page!=='wire' && page!=='effects' && page!=='output'&& <LayerControl ui={ui}/>}
    {page==='wire'&&ui.lab.signal?<SignalFacts ui={ui} d={d} q={ui.lab.signal}/>:page==='layers'?<Trajectory {...props}/>:page==='attention'?<AttentionMath ui={ui} d={d}/>:
      page==='experts'?<ExpertMath ui={ui} d={d}/>:page==='output'?<Output ui={ui} d={d}/>:<DepthScan ui={ui} d={d}/>}
  </>
}
