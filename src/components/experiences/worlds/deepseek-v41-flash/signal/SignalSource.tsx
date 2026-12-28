import { ArrowRight } from '@phosphor-icons/react'
import { Evidence } from '../Controls'
import { Shard } from '../Matrix'
import { text } from '../evidence'
import { layerParams } from '../evidence/anatomy'
import { pretty } from '../model'
import { FIRST, HEAD, tr, unitAt } from '../pathway'
import type { SignalProps } from './SignalControls'
import { structuralSite } from './reference'

export function Reference({ui,d,q}:SignalProps){
  const {copy:{line},lab:{lang},go}=ui
  const l=d.layer
  const {unit,part,source,rows}=structuralSite(l.id,q.name,d.projection.id===384)
  const here=unit<FIRST?'E':unit===HEAD?'RMS':'L'+(unit-FIRST)
  const sum=layerParams(l.id)
  const expert=q.name==='gate'||q.name==='up'||q.name==='product'||q.name==='down'
  const widths=expert?'5120 → 2 × 2304 → 5120':q.name==='phase'?'64 × 512 · RoPE 64':
    q.name==='mix'?'4 × 5120 → 4 × 5120':source.shape
  const local=q.net.columns.map(c=>c.values.length).join(' → ')
  return <details className="ds-reference-rows" data-module={unit} data-station={part}>
    <summary>{line('查大模型的对应位置','Find this in the full model')} · {here}</summary>
    <Evidence type="mini">{line('眼前各列的显示数量','Values shown per column')}</Evidence>
    <code>{local}</code>
    <Evidence type="architecture">{line('公开架构','Published architecture')} · {here}</Evidence>
    <div className="ds-eval"><span>{expert?line('单个专家','One expert'):tr(lang,source.name)}</span></div>
    <code>{widths}</code>
    {q.name==='phase'&&<p>{line('每头最后 64 维分成 32 对。微型例子只取其中第 0、16、31 对频率。旋转没有独立权重。',
      'The last 64 dimensions of each head form 32 pairs. The miniature uses frequencies 0, 16 and 31. Rotation itself has no learned weights.')}</p>}
    {q.name==='index'&&<p>{line('索引向量由 L'+l.kv+' 建立，查询与筛选在 L'+l.index+'。列出的是源层权重。',
      'L'+l.kv+' owns the index keys. L'+l.index+' makes the selection. The listed weights belong to those source layers.')}</p>}
    {q.name==='router'&&<p>{line('这里只列文字用到的门矩阵和挑选偏置。视觉偏置 bias_vl 另列在结构图中。','Only the text router and its selection bias are shown. The image bias, bias_vl, is on the structural diagram.')}</p>}
    {expert&&<p>{line('每位专家有 '+pretty(text.moe_intermediate_size)+' 个中间分量。公开模型对当前词选了哪些专家、哪一维最强，都没有实测数据。',
      'Each expert has '+pretty(text.moe_intermediate_size)+' internal coordinates. We have no measurement of which experts or values the checkpoint used for this input.')}</p>}
    {rows.length>0?<>
      <small>{line('相关权重的名称与分片来自固定索引。逻辑形状由配置和代码推算。没有下载权重分片。',
        'Names and shards come from the pinned index. Shapes are inferred from configuration and code. No weight files were downloaded.')}</small>
      {rows.map(r=><section className="ds-reference-row" key={r.key}>
        <div className="ds-eval">
          <span>[{r.shape.map(pretty).join(' × ')}]{r.copies>1?' × '+r.copies:''}</span>
          <b>{pretty(r.count)}</b>
        </div>
        <Shard ui={ui} row={r}/>
      </section>)}
    </>:q.name!=='phase'&&<small>{line('这里传递或组合已有值，没有单独的权重矩阵。','This operation passes or combines existing values. It has no separate weight matrix.')}</small>}
    <div className="ds-eval"><span>L{l.id} · {line('全层逻辑参数','Layer scalars')}</span><b>{pretty(sum.total)}</b></div>
    {l.engram&&<small>{line('其中包括本层的条件记忆，主干总数中单列。','Includes this layer’s conditional memory, counted separately in backbone totals.')}</small>}
    <button type="button" className="ds-match ds-open-official"
      onClick={()=>go('board',{...unitAt(unit),part,shown:true})}>
      {line('打开公开结构图','Open the structure')} · {here} <ArrowRight/>
    </button>
  </details>
}
