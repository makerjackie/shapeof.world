import {useState} from 'react'
import { Tabs } from '~/components/experiences/world-kit'
import { Relative } from './signal/Relative'
import { Range } from './Controls'
import { CoordinatesTable, Terms, vec, type Detail } from './DepthCells'
import { rotation } from './evidence/operations'
import { depthSpec } from './mini/depth'
import { Learn } from './Operators'
import { visible, pct } from './model'
import { numeric } from './wire'

function Rotary({ui,d}:Detail){
  const {line}=ui.copy
  const [cursor,pick]=useState(0)
  const a=d.layer.attention
  const pos=d.current.position
  const pair=depthSpec.rotaryPairs[cursor]
  const start=6+cursor*2
  const [x,y]=a.qRaw.slice(start,start+2)
  const {cos,sin,u,v,radians}=rotation(d.layer.id,pos,pair,x,y)
  const large=Math.max(Math.hypot(x,y),.001)
  const xx=(v:number)=>82+57*v/large, yy=(v:number)=>76-57*v/large
  return <div className="ds-depth-rotation">
    <div className="ds-eval"><span>p = {pos} · i = {pair}</span>
      <b>φ ≈ {String(+radians.toPrecision(6))} rad</b></div>
    <svg viewBox="0 0 340 154" aria-hidden="true" className="ds-graph">
      <path className="ds-grid" d="M9 76 H155 M82 3 V149"/>
      <circle cx="82" cy="76" r="57" className="ds-ring"/>
      <line x1="82" y1="76" x2={xx(x)} y2={yy(y)} stroke="#ffcc79" strokeWidth="2"/>
      <line x1="82" y1="76" x2={xx(u)} y2={yy(v)} className="ds-curve"/>
      <circle cx={xx(x)} cy={yy(y)} r="4" className="ds-home-dot"/>
      <circle cx={xx(u)} cy={yy(v)} r="3.5" style={{fill:'#76e6d8'}}/>
      <text x="160" y="32" style={{fill:'#ffcf72'}}>{line('原始','Before')} · Q{start+1}, Q{start+2}</text>
      <text x="160" y="55">{numeric(x,5)}, {numeric(y,5)}</text>
      <text x="160" y="94" style={{fill:'#76e6d8'}}>{line('带上位置','After RoPE')}</text>
      <text x="160" y="117">{numeric(u,5)}, {numeric(v,5)}</text>
    </svg>
    <Tabs label={line('通道对','Rotary pair')} value={String(cursor)} onChange={v=>pick(+v)}
      tabs={depthSpec.rotaryPairs.map((p,i)=>({id:String(i),label:'i = '+p}))}/>
    <code>{'cos φ = '+numeric(cos,7)+'    sin φ = '+numeric(sin,7)+'\n'}
      {'x′ = x cos φ − y sin φ\ny′ = x sin φ + y cos φ'}</code>
    <small>{line('微型网络从公开的 32 对频率里取三对，只转最后六维。位置从 0 起。换一层或换下方输入位置再看。',
      'The miniature uses three of the 32 public frequency pairs on its last six coordinates. Position starts at zero. Try another layer or token.')}</small>
  </div>
}

export function TokenStrip({ui,d}:Detail){
  const {lab:{input},onPick,copy:{line}}=ui
  return <div className="ds-chips ds-depth-ids" role="group" aria-label={line('选择文字位置','Choose text position')}>
    {input.tokens.map((t,i)=><button key={i} type="button" aria-pressed={i===d.current.position}
      data-text-position={i} onClick={()=>onPick('token',i)}>#{i} {visible(t.text)}</button>)}
  </div>
}

export function AttentionMath({ui,d}:Detail){
  const {copy:{line},lab:{input}}=ui
  const a=d.layer.attention
  const [cursor,pick]=useState(-1)
  const [channel,set]=useState(0)
  const weights=a.rows.map(r=>r.weight)
  const j=cursor>=0 && cursor<a.rows.length ? cursor:weights.indexOf(Math.max(...weights))
  const selected=a.rows[j]
  const grouped=selected.pool
  const selection=a.selection
  const label=(i:number)=> {
    const r=a.rows[i]
    return (r.global?'G':'L')+' #'+r.position+(r.length===1?'':'–'+(r.position+r.length-1))
  }
  const tokens=(i:number)=>{
    const r=a.rows[i]
    return input.tokens.slice(r.position,r.position+r.length).map(t=>t.text).join('')
  }
  return <>
    <div className="ds-eval"><span>{line('查询的旋转','Query rotation')}</span><b>RoPE · L{d.layer.id}</b></div>
    <Rotary ui={ui} d={d}/>
    <TokenStrip ui={ui} d={d}/>
    <details><summary>{line('只改位置，比较注意力分数','Test the effect of relative position')}</summary>
      <Relative ui={ui} d={d} key={d.layer.id}/>
    </details>
    <Learn ui={ui} ids={d.layer.id>=2?['query','kv','rope','yarn']:['query','kv','rope']}/>
    <h4>{line('它读了哪些位置？','Which positions were read?')}</h4>
    <div className="ds-eval">
      <span>{line('局部 ','Local ')}{a.localCount} + {line('全局 ','Global ')}{a.globalCount}</span>
      <b>sink {pct(a.sink)}</b>
    </div>
    {selection && <details className="ds-depth-selected">
      <summary>{line('全局位置怎么选？','How were global entries selected?')} · {d.layer.kind}</summary>
      <p>{line('全局 KV 来自 L'+d.layer.kv+'，沿用 L'+selection.layer+' 选择的编号。展示的是文字位置，从 0 起。每次最多选三组。',
        'Global KV comes from L'+d.layer.kv+'. The position selection comes from L'+selection.layer+'. Positions start at zero. At most three groups enter.')}</p>
      <code>{'q · '+selection.queries.length+' × 6\n'+selection.queries.map(v=>vec(v)).join('\n')+
        '\nw · '+vec(selection.weights)+'\n'+(selection.candidates.length?'pool · '+selection.candidates.join(', ')+'\n':'')+
        'Top 3 · '+(selection.selected.join(', ')||'–')}</code>
      <table className="ds-data">
        <thead><tr><th>#</th><th>{line('索引分','Index score')}</th><th>{line('入选','Kept')}</th></tr></thead>
        <tbody>{selection.positions.map((p,i)=><tr key={p} data-on={selection.selected.includes(p)}>
          <th>{p}</th><td>{numeric(selection.scores[i],6)}</td><td>{selection.selected.includes(p)?'✓':'–'}</td>
        </tr>)}</tbody>
      </table>
      {a.pending>0&&<p>{line('最新一位还没配成一组，等待下一位。','The newest position is waiting for its partner.')}</p>}
      <Learn ui={ui} ids={['global','index','candidate','reuse']}/>
    </details>}
    <div className="ds-depth-rows">
      {a.rows.map((r,i)=><button type="button" aria-pressed={i===j} data-bank={r.global?'G':'L'} key={i}
        onClick={()=>pick(i)}>
        <span>{label(i)}</span><b>{visible(tokens(i))}</b>
        <span className="ds-weight-line"><i style={{width:r.weight*100+'%'}}/></span><span>{pct(r.weight)}</span>
      </button>)}
    </div>
    <small>{line('L 为局部，G 为全局。两份记忆可以指向同一位置，一起归一化。sink 留下一份权重，对应值为零。',
      'L is local and G global. Both banks may refer to the same position and share a softmax. The sink receives weight but returns zero.')}</small>
    <div className="ds-eval"><span>{label(j)}</span><b>{visible(tokens(j))}</b></div>
    <Terms key={j} ui={ui} inputs={a.q} weights={selected.kv} terms={a.q.map((x,i)=>x*selected.kv[i])} tag="Q · K"/>
    <code>{'score = Q · K / √12 ≈ '+numeric(selected.score,6)+'\nα = softmax(score) ≈ '+numeric(selected.weight,6)}</code>
    {grouped&&<details className="ds-depth-pool">
      <summary>{line('拆开两位合并','Inspect pair pooling')}</summary>
      <CoordinatesTable names={['A','B','w(A)']} values={[grouped.first,grouped.second,grouped.firstWeight]}/>
      <code>{'v = w ⊙ A + (1−w) ⊙ B\nNorm(v)\n'+vec(grouped.normalized)}</code>
      <Learn ui={ui} ids={['compress']}/>
    </details>}
    <Range min={1} max={12} name={line('读出分量','Value channel')} value={channel+1} set={n=>set(n-1)}/>
    <code>{'α × V = '+numeric(selected.weight,5)+' × '+numeric(selected.kv[channel],5)+' ≈ '+numeric(selected.weight*selected.kv[channel],6)+
      '\nΣ αV = '+numeric(a.context[channel],6)}</code>
    <details><summary>{line('从汇总到写回','From sum to projection')}</summary>
      <CoordinatesTable names={['Σ αV','RoPE⁻¹','Wₒ']} values={[a.context,a.unrotated,a.projection]} focus={channel}/>
    </details>
    <Learn ui={ui} ids={['attend','softmax','sink','out']}/>
    <small>{line('这里显示注意力的一次加权。其他位置、专家和残差也会影响最后的词。',
      'This is a weighted read. Other positions, experts and residuals also affect the final choice.')}</small>
  </>
}
