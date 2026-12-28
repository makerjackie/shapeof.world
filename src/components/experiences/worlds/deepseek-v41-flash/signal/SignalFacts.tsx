import { CaretRight } from '@phosphor-icons/react'
import { Learn } from '../Operators'
import { Range } from '../Controls'
import { numeric } from '../wire'
import { selectStep } from './order'
import { describe, names } from './words'
import { rowName } from './path'
import { Datum, liveDimension, type SignalProps } from './SignalControls'
import { Relative } from './Relative'
import { Reference } from './SignalSource'
import { LivePlot } from './LivePlot'
import { Impact } from './Unit'
import { sum } from './plot'

/** Keep the drawing in sight. All links can also be reached by range or
 * keyboard: even connections that overlap when the camera is far away. */
export function SignalFacts({ui,d,q}:SignalProps) {
  const {copy:{line},lab:{s},set}=ui
  const {net,index,order,focus:f}=q
  const story=describe(d,s,q)
  const jump=(n:number)=>{
    set({...selectStep(n),focus:false})
    ui.close()
  }
  const total=sum(q.siblings.map(i=>net.edges[i].term))
  const go=(i:number)=>set({...q.pair(i),shown:true},'signal-wire',i/net.edges.length)
  const col=net.columns[q.pin]
  const adj=Array.from(new Set([...q.incoming,...q.outgoing]))
  const at=adj.indexOf(f.edge)
  const activate=q.name==='gate'||q.name==='product'
  const x=liveDimension(q,s.channel)
  return <>
    <div className="ds-eval ds-signal-focus"><span>{q.start} → {q.end}</span><b>{numeric(q.y,6)}</b></div>
    <Datum q={q}/>
    <p>{story.note}</p>
    <code>{story.formula}</code>
    <LivePlot ui={ui} d={d} q={q}/>
    {activate && <button type="button" className="ds-match ds-signal-plot"
      onClick={()=>{set({channel:x});ui.explain('silu')}}>
      {line('把第 '+(x+1)+' 维放到激活曲线上','Plot coordinate '+(x+1)+' on SiLU')}<CaretRight/>
    </button>}
    {q.name==='phase'&&<Relative ui={ui} d={d} pair={Math.max(0,Math.floor((q.link.j-6)/2))} key={s.layer}/>}
    <Reference ui={ui} d={d} q={q}/>
    {activate&&<Impact ui={ui} d={d}/>}
    <Learn ui={ui} ids={story.ids}/>
    <div className="ds-eval"><span>{line('当前节点','Selected node')}</span><b>{q.label} = {numeric(col.values[q.i],7)}</b></div>
    <Range name={line('逐条连线','All wires')} value={f.edge+1} min={1} max={net.edges.length}
      show={String(f.edge+1)+' / '+net.edges.length} set={i=>go(i-1)}/>
    {adj.length>1&&at>=0&&<Range name={line('连接此点','At node')} value={at+1} min={1} max={adj.length}
      show={String(at+1)+' / '+adj.length} set={i=>set({edge:adj[i-1],node:f.node},'signal-node',(i-1)/adj.length)}/>}
    <div className="ds-eval"><span>{q.end}</span><b>{q.step??('Σ '+q.siblings.length)} = {numeric(total,7)}</b></div>
    <table className="ds-data ds-signal-products">
      <thead><tr><th>{line('来源','From')}</th><th>x</th><th>{q.step?line('操作','Op'):'×'}</th><th>{line('贡献','Term')}</th></tr></thead>
      <tbody>{q.siblings.map(i=>{
        const e=net.edges[i],c=net.columns[e.from]
        return <tr key={i} data-on={i===f.edge} data-x={c.values[e.i]} data-term={e.term} data-w={e.weight}>
          <th><button type="button" aria-pressed={i===f.edge} onClick={()=>go(i)}>{rowName(c,e.i)}</button></th>
          <td>{numeric(c.values[e.i],4)}</td><td>{q.notes[i]??numeric(e.weight,4)}</td><td>{numeric(e.term,5)}</td>
        </tr>
      })}</tbody>
    </table>
    <small>{q.step?
      line('这条线表示映射结果。归一化和筛选还会使用其他行的数据。','This line shows a mapped result. Selection and normalization also read other rows.'):
      line('这里列出所选目标的全部输入。求和使用未舍入的值。','These are all inputs to this destination. The sum uses unrounded values.')}</small>
    {q.name==='attend' && q.size>10 && <p>{line('只展开临近所选位置的十条记录。Σ rest 是其余记录实际贡献之和。拖动读取位置可以展开每一项。',
      'Ten rows around the selected entry are expanded. Σ rest is the exact contribution of the remaining rows. Move the read row to expose any term.')}</p>}
    {q.name==='index' && <p>{line('索引分数来自 L'+d.layer.index+'，键来自 L'+d.layer.kv+'。在 Reuse 层查看的是之前保留的数值。',
      'L'+d.layer.index+' supplied the index scores and L'+d.layer.kv+' supplied the keys. At Reuse layers the values are inherited.')}</p>}
    <div className="ds-eval"><span>{line('这一层的全部操作','All operations here')}</span><b>L{s.layer} · {d.layer.kind}</b></div>
    <div className="ds-chips ds-signal-path">{order.map((item,j)=><button type="button" key={item}
      data-jump={item} aria-pressed={index===j} onClick={()=>jump(j)}>{j+1} · {line(...names[item])}</button>)}</div>
    <small>{line('有些支路实际并行。播放顺序方便你逐一查看，不代表真实时间。',
      'Some branches run in parallel. The viewing order is for inspection and conveys no timing information.')}</small>
  </>
}
