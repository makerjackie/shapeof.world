import { useState } from 'react'
import { matrixRows, type MatrixRow } from './evidence/matrices'
import { locateCopy } from './evidence/shards'
import { Range } from './Controls'
import { pretty } from './model'
import type { Session } from './session'
import { numeric, type Probe } from './wire'

type UI={ui:Session}

/** A slider chooses an index key, never a value at that location. */
export function Shard({ui,row,start=0}:UI&{row:MatrixRow;start?:number}){
  const {copy:{line}}=ui
  const [current,select]=useState(start)
  const k=Math.max(0,Math.min(row.copies-1,current))
  const {weight,scale}=locateCopy(row,k)
  return <div className="ds-shard-file" data-file={weight.id} data-name={weight.name}>
    {row.copies>1&&<Range name={line('选择编号','Index')} value={k} min={0} max={row.copies-1} set={select}
      show={String(k)+' / '+(row.copies-1)}/>}
    <code>{weight.name}{scale?'\n'+scale.name:''}</code>
    <div className="ds-eval"><span>{line('索引分片','Shard')} · {weight.id} / {weight.total}</span>
      <b>{pretty(weight.count)} {line('个键','keys')}</b></div>
    <code className="ds-shard-location">{weight.file}{scale&&weight.file!==scale.file?'\n'+scale.file:''}</code>
    {row.copies>1&&<small>{line('同组只展开一份，编号从 0 起。每份含 ','One member of this group, numbered from zero. Scalars per member ')}
      {pretty(row.count/row.copies)}{line(' 个逻辑参数。','.')}</small>}
  </div>
}

/** Shapes are known, values are not. Never paint simulated numbers into the checkpoint. */
export function Ledger({ui}:UI) {
  const {lab:{unit,partIndex,part},copy:{line}}=ui
  const rows=matrixRows(unit,partIndex)
  if (!rows.length) return <small>{line('这一步没有单独计入新参数，使用已有数据、共享权重或固定规则。',
    'No new parameters are counted here. This step uses existing values, shared weights or a fixed rule.')}</small>
  return <details className="ds-ledger">
    <summary>{line('展开权重矩阵','Weight tensors')} · {rows.length}{line(' 组',' groups')}</summary>
    <p>{line('名称按固定检查点的权重索引核对。形状来自配置和源码。线性矩阵按输出行、输入列读取，区间含两端。',
      'Names follow the snapshot index. Shapes come from configuration and code. Linear matrices use output rows and input columns. Both range endpoints are included.')}</p>
    {rows.map(r=><section key={r.key} data-tensor={r.exampleKey}>
      <code>{r.key}</code>
      <div className="ds-eval">
        <span>[{r.shape.map(pretty).join(' × ')}]{r.copies>1?' × '+pretty(r.copies):''}</span>
        <b>{pretty(r.count)}</b>
      </div>
      <details className="ds-check-shard">
        <summary>{line('核对索引键与分片','Index keys and shard')}</summary>
        <Shard ui={ui} row={r}/>
      </details>
    </section>)}
    <div className="ds-eval"><span>{line('合计','Total')}</span><b>{pretty(part.parameters)}</b></div>
    <small>{line('这里只数逻辑参数，量化用的 .scale 元数据另列。没有下载权重分片，无法读取各格的真实数值。',
       'The total counts logical parameters. Quantizer .scale metadata is separate. Weight shards were not downloaded, so individual values are unavailable.')}</small>
  </details>
}

/** An actual small matrix. Every cell selects the same edge as the 3D diagram. */
export function Matrix({ui,a}:UI & {a:Probe}) {
  const {copy:{line},set}=ui
  const [open,show] = useState(false)
  const [terms,setTerms]=useState(false)
  const {net,focus,read}=a
  const weights=net.edges.flatMap((e,index)=>e.from===0 && e.to===1 && (e.kind==='fixed'||e.kind==='fitted') ? [index] : [])
  const h=net.columns[1].values.length,w=net.columns[0].values.length
  if (!weights.length || weights.length!==h*w) return null
  const text=(i:number)=>{
    const e=net.edges[i]
    return read(0,e.i)+' → '+read(1,e.j)+' · '+numeric(e.weight,5)+' × '+numeric(net.columns[0].values[e.i],5)+' ≈ '+numeric(e.term,5)
  }
  const value=(i:number)=>terms?net.edges[i].term:net.edges[i].weight
  const peak=Math.max(1e-10,...weights.map(i=>Math.abs(value(i))))
  return <details className="ds-weight-table" onToggle={e=>show(e.currentTarget.open)}>
    <summary>{line('点矩阵选线','Pick a matrix cell')} · {h} × {w}</summary>
    {open && <>
      <div className="ds-chips">
        <button type="button" aria-pressed={!terms} onClick={()=>setTerms(false)}>{line('权重 w','Weight w')}</button>
        <button type="button" aria-pressed={terms} onClick={()=>setTerms(true)}>{line('乘积 xw','Product xw')}</button>
      </div>
      <small>{line('每行对应一个输出，每列对应一个输入。青绿为正，珊瑚色为负。','One output per row and one input per column. Teal is positive, coral negative.')}</small>
      <div className="ds-heat" style={{gridTemplateColumns:'repeat('+w+',minmax(0,1fr))'}}>
        {weights.map((index,n)=>{
          const e=net.edges[index], x=value(index)
          const name=text(index)
          const alpha=.11+.89*Math.sqrt(Math.abs(x)/peak)
          const color=x===0?'#273545':'rgba('+(x<0?'255,139,115':'96,230,209')+','+alpha+')'
          const selected=focus.edge===index
          return <button type="button" key={index} data-wire-slot={index} aria-label={name} title={name}
            tabIndex={selected||(!weights.includes(focus.edge)&&n===0)?0:-1}
            style={{background:color,gridRow:e.j+1,gridColumn:e.i+1}}
            aria-pressed={selected} onClick={()=>{if(!selected)set({edge:index,node:-1,shown:true,gain:1})}}
            onKeyDown={event=>{
              const offsets:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-w,ArrowDown:w}
              if (!Object.hasOwn(offsets,event.key))return
              event.preventDefault()
              event.stopPropagation()
              const next=weights[n+offsets[event.key]]
              if(next===undefined)return
              const cell=event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-wire-slot="'+next+'"]')
              cell?.focus({preventScroll:true})
              cell?.click()
            }}/>
        })}
      </div>
      <code>{weights.includes(focus.edge)?text(focus.edge):line('点一格查看这条线。','Choose a cell to see the wire.')}</code>
      <small>{line('饱和度按绝对值的平方根缩放，最大值 ','Intensity scales with the square root of magnitude. Peak ')}{numeric(peak,5)}</small>
    </>}
  </details>
}
