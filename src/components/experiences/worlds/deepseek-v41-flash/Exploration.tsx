import { ArrowBendDownRight, ArrowLeft, ArrowRight, ArrowUUpLeft, CaretRight, CirclesThreePlus, Graph, Stack } from '@phosphor-icons/react'
import { Action, Tabs, Transport } from '~/components/experiences/world-kit'
import type { Session } from './session'
import { ContextTabs, Range } from './Controls'
import { signalForPart } from './signal/reference'
import { zoomTo } from './signal/order'
import { DepthControls, DepthEntry } from './DepthControls'
import { unitName } from './inside'
import { networkOps } from './mini/network-types'
import { pct, visible } from './model'
import { DRAFT, DRAW, ENTRY, FIRST, HEAD, MERGE, VISION, isBlock, machineWeight, scaleOf, unitAt } from './pathway'
import { layerParams, reportedParams } from './evidence/anatomy'
import { operatorAt } from './walker'
import { pathLinks, pointFor } from './pathFinder'
import { MaskPath, MuteControls } from './Mask'
import { differenceFor, equation, numeric, opNote } from './wire'

type UI = {ui:Session}

function Track({ui}:UI) {
  const {lab:{lang,s,unit,parts,partIndex,flow},w,copy:{line},set,running,play}=ui
  const machine=s.at==='machine', board=s.at==='board', overview=s.at==='flow'
  const label = machine?line('模型部件','Model part'):board?line('部件内的运算','Operation in this part'):overview?w.flow:w.neurons
  const value=machine?unit:board?partIndex:overview?s.point:networkOps.indexOf(s.op)
  const count=machine?DRAFT+1:board?parts.length:flow?.points.length??networkOps.length
  const change=(index:number)=>{
    const fields=machine?{...unitAt(index),part:0}:board?{part:index}:overview?{point:index}:
      ui.lab.intervention && index>=17 && index<=19 ? {op:networkOps[index],node:-1,edge:-1} : operatorAt(networkOps[index])
    set({...fields,shown:true},'progress',index/(count-1))
  }
  const readout=machine ? unitName(unit,lang) : (value+1)+' / '+count
  const start=machine?line('全机','Model'):board?unitName(unit,lang):overview?line('全程','Path'):line('运算','Op')
  return <Transport label={label} value={value} max={count-1} step={1} onChange={change}
    playing={running} onPlay={play} playLabel={running?line('暂停','Pause'):line('播放计算路径','Play the path')}
    start={start} readout={readout} />
}

function Machine({ui}:UI) {
  const {lab:{s,unit,layer,lang},copy:{line},w,set,go}=ui
  const block=isBlock(unit)
  const select=(i:number)=>set({...unitAt(i),part:0,shown:true})
  const index=layer.index
  const p=layerParams(s.layer)
  const cost=machineWeight(unit)
  const text=block?line('本层含挂接模块','Layer incl. memory'):unitName(unit,lang)
  return <>
    <button type="button" className="ds-budget" onClick={ui.open}>
      <span>{line('语言主干','Backbone')} <b>{scaleOf(reportedParams.backbone)}</b></span>
      <span>Engram <b>{scaleOf(reportedParams.engram)}</b></span>
      <CaretRight />
    </button>
    <Track ui={ui}/>
    <div className="ds-jump" role="group" aria-label={line('跳到结构','Jump to a component')}>
      {[
        [ENTRY,line('文字','Text')],[VISION,line('视觉','ViT')],[MERGE,line('合流','Join')],
        [FIRST+14,'L14'],[FIRST+20,'L20'],[HEAD,line('词头','Head')],[DRAW,'ID'],[DRAFT,'DSpark'],
      ].map(([i,label])=><button key={i} type="button" data-unit={i} aria-pressed={unit===i} onClick={()=>select(Number(i))}>{label}</button>)}
    </div>
    <div className="ds-inventory">
      <span>{text} <b>{scaleOf(cost)}</b></span>
      <span>{block ? 'KV '+(layer.kv===null?'–':'L'+layer.kv)+'  ·  IDX '+(index===null?'–':'L'+index) : line('按形状推算','By shape')}</span>
    </div>
    {block && <p className="ds-support">{line('每个词用 6 + 1 个专家，专家矩阵共约 ','Six routed experts plus one shared use about ')}
      {scaleOf(p.activeExperts)}{line(' 个权重。',' weights per token.')}</p>}
    <div className="ds-runline">
      <Action outline icon={Stack} onClick={()=>go('board')}>{block?line('拆开 L','Open L')+s.layer:line('拆开这个部件','Open part')}</Action>
      <DepthEntry ui={ui}/>
    </div>
    <span className="ds-unit-note">{w.architecture} · {line('B 为十亿，M 为百万。明细按形状推算。','B = billion, M = million. Details estimated from shapes.')}</span>
  </>
}

function Board({ui}:UI) {
  const {lab:{unit,part,partIndex,lang,s},copy:{line},go}=ui
  const op=part.example
  const topic=part.ops[0]
  const functionId = (['silu','visionRope','rope','gelu','relu','softplus','softmax','rms'] as const)
    .find(id=>part.ops.includes(id))
  const functionLabel = {silu:'SiLU',visionRope:'2D RoPE',rope:'RoPE',gelu:'GELU',relu:'ReLU',softplus:'Softplus',softmax:'Softmax',rms:'RMSNorm'}
  const count=part.parameters
  const special = unit===VISION || unit===MERGE ? 'crop' : unit===DRAFT ? 'machine' : null
  return <>
    <div className="ds-runline">
      <button type="button" className="ds-quiet ds-return-model" onClick={()=>go('machine',{shown:true})}>
        <ArrowLeft />{line('整机','Model')} · {unitName(unit,lang)}
      </button>
      <button type="button" className="ds-inline ds-operators" onClick={ui.open}>{line('原理与公式','How it works')}<CaretRight /></button>
    </div>
    <Track ui={ui}/>
    <button type="button" className="ds-assembly" onClick={()=>ui.explain(topic)}>
      <span>{part.shape}</span><CaretRight />
    </button>
    <div className="ds-runline ds-operation">
      <span>{count ? line('参数约 ','~')+scaleOf(count):line('不新增参数','No new weights')}</span>
      <button type="button" className="ds-op-link" data-op={functionId??topic} onClick={()=>ui.explain(functionId??topic)}>
        {functionId ? functionLabel[functionId] : part.tag} <CaretRight/>
      </button>
    </div>
    <div className="ds-runline ds-launch">
      {op ? <Action outline icon={Graph} onClick={()=>go('neurons',operatorAt(op))}>{isBlock(unit)?line('两层示例','2-layer demo'):line('在小网络里算','Try in mini model')}</Action>
        : <Action outline icon={CirclesThreePlus} onClick={()=>ui.explain(topic)}>{line('查看原理','See mechanism')}</Action>}
      {ui.backToSignal?<button type="button" className="ds-inline ds-resume-operation" onClick={ui.undo}>
        <ArrowLeft/>{line('回到算式','Back to wire')}</button>:isBlock(unit)?<button type="button" className="ds-inline ds-open-operation"
        onClick={()=>go('machine',{...zoomTo(s.layer,signalForPart(s.layer,partIndex)),unit:-1,
          part:0,branchRank:partIndex===8?6:0,channel:0})}>
        {line('同层实算','Trace L'+s.layer)} <ArrowRight/>
      </button>:<button type="button" className="ds-inline" onClick={()=>go(special??'flow',{point:0})}>
        {special==='crop'?line('加图','Image'):special==='machine'?line('回整机','Model'):line('完整路径','Full path')}<ArrowRight />
      </button>}
    </div>
  </>
}

/** A small, signed readout. No values from the full checkpoint are available.
 * The local peak is the scale of this one row and is printed beside it. */
export function Signal({values}:{values:readonly number[]}) {
  const peak=Math.max(0,...values.map(Math.abs))
  return <span className="ds-signal" aria-hidden="true">
    {values.map((v,i)=><i key={i} data-below={v<0||undefined} style={{height:(peak?Math.abs(v)/peak*48:0)+'%'}} />)}
  </span>
}

function Flow({ui}:UI) {
  const {lab:{s,flow,point,input,next,choices},copy:{line},go,onPick}=ui
  if (!point || !flow) return null
  const word=visible(input.tokens[input.selected].text)
  const final=point.kind==='id'
  const suffix=final ? s.manual?line('手选','Picked'):line('抽中','Draw') : line('首选','Top')
  const action=()=>onPick('module',s.point)
  const magnitude=Math.max(...point.value.map(Math.abs))
  return <>
    <div className="ds-runline">
      <ContextTabs ui={ui} />
      <span className="ds-sequence"><span>{word} <ArrowRight /></span> <small>{suffix}</small> <b>{visible((final?next:choices[0]).text)}</b></span>
    </div>
    <Track ui={ui}/>
    <button type="button" className="ds-assembly ds-flow-vector" onClick={ui.open}>
      <span>{point.tag}</span>
      {point.kind==='id' ? <b>{point.value[0]}</b> : <>
        <Signal values={point.value} />
        <small>±{numeric(magnitude)}</small>
      </>}
      <CaretRight />
    </button>
    <div className="ds-runline ds-launch">
      <Action outline icon={CirclesThreePlus} onClick={action}>{line('拆开这一步','Open this step')}</Action>
      <button type="button" className="ds-inline ds-head" onClick={()=>go('neurons',{...operatorAt('head'),point:11})}>
        {line('调一条权重','Edit a weight')}<ArrowRight />
      </button>
    </div>
    <span className="ds-unit-note">{line('微型模型实算 · 编码 1 层，解码 1 层 · 12 维','Mini model · 1 encoder layer, 1 decoder layer · 12D')}</span>
  </>
}

function Intervention({ui}:UI) {
  const {lab:{wire:a,choices,s},copy:{line},set}=ui
  if (!a || !a.affected) return null
  const before=differenceFor(a,choices)!
  const best=a.adjusted[0]
  const change=(gain:number)=>set({gain,shown:true},'weight',gain/2)
  return <>
    <Range name={line('权重倍率','Weight')} value={s.gain} min={0} max={2} step={.01}
      show={'× '+s.gain.toFixed(2)} set={change}/>
    <div className="ds-runline ds-impact">
      <button type="button" className="ds-outcome" onClick={ui.open}>
        <b>{visible(before.text)}</b>
        <span>{pct(before.p)} → <strong>{pct(a.affected.p)}</strong></span>
        <span>{line('首选','Top')} <b>{visible(best.text)}</b></span>
      </button>
      <button type="button" className="ds-inline ds-cut" onClick={()=>change(s.gain===1?0:1)}>
        {s.gain!==1 && <ArrowUUpLeft />}{s.gain===1?line('断开','Cut'):line('还原','Reset')}
      </button>
    </div>
  </>
}

function LocalTools({ui}:UI) {
  const {lab:{s,wire:a,position},copy:{line},set,go}=ui
  if (!a) return null
  const facts=a.net.facts
  if (s.op==='head') return <Intervention ui={ui} />
  if (s.op==='expert') return <div className="ds-runline">
    <Tabs label={line('正在参与的专家','Participating experts')} value={String(facts.expert)}
      tabs={a.net.experts.map(id=>({id:String(id),label:id===8?line('共享','Shared'):'#'+id}))}
      onChange={id=>set({tiny:Number(id),edge:-1,node:-1,shown:true})}/>
    <button className="ds-inline" type="button" onClick={()=>ui.explain('silu')}>SiLU <CaretRight /></button>
  </div>
  if (['encK','encV','decK','decV','globalK','globalV','encScore','decScore'].includes(s.op) && position>0) {
    return <Range name={line('查看位置','Position')} min={1} max={position+1} value={1+(s.keyRow<0?facts.keyPosition??position:Math.min(s.keyRow,position))}
      set={v=>set({keyRow:v-1,edge:-1,node:-1,shown:true},'key',v/(position+1))} />
  }
  if (s.op==='memory' || s.op.endsWith('Attention') || s.op==='mix') {
    return <Range name={line('分量','Coordinate')} min={1} max={12} value={s.channel+1}
      set={v=>set({channel:v-1,node:-1,edge:-1,shown:true},'channel',v/12)} />
  }
  if (s.op==='sample') return <Action outline icon={ArrowBendDownRight} onClick={()=>go('sample')}>{line('试试温度和抽样','Try sampling')}</Action>
  return <div className="ds-runline">
    <button type="button" className="ds-inline" onClick={ui.open}>{line('展开全部入边','All inputs')}<CaretRight /></button>
    <button type="button" className="ds-inline ds-head" onClick={()=>set({...operatorAt('head'),shown:true})}>{line('调一条权重','Edit a weight')}<ArrowRight /></button>
  </div>
}

function Neurons({ui}:UI) {
  const {lab:{wire:a,s,lang},copy:{line},go,set}=ui
  if (!a) return null
  const {wire:e,source,target,read}=a
  const op=opNote(lang,s.op)
  const flowId = pointFor(a)
  const incoming = pathLinks(a,ui.lab.slots)[0]
  return <>
    <div className="ds-runline">
      <ContextTabs ui={ui}/>
      {incoming && !ui.lab.intervention && <button type="button" className="ds-inline ds-reverse" onClick={()=>set(incoming.fields)}>
        <ArrowLeft/>{line('追到上游','Trace back')}
      </button>}
      <button type="button" className="ds-quiet ds-return-path" onClick={()=>go('flow',{point:flowId,shown:true})}>
        {line('看全程','Full path')} <CaretRight/>
      </button>
    </div>
    <Track ui={ui}/>
    {source && target && <button type="button" data-wire={a.focus.edge} className="ds-assembly ds-wire" onClick={ui.open}>
      <span>{read(e.from,e.i)} → {read(e.to,e.j)}</span>
      <b>{equation(a)}</b><CaretRight />
    </button>}
    {ui.lab.intervention ? <MaskPath ui={ui}/> : <LocalTools ui={ui}/>}
    {ui.lab.intervention ? null : s.op==='expert' ? <MuteControls ui={ui}/> : s.op==='decScore' ? <div className="ds-runline ds-choice">
      <Tabs label={line('键来源','Key bank')} value={s.globalKey?'g':'l'}
        tabs={[{id:'l',label:line('局部','Local')},{id:'g',label:line('全局','Global')}]}
        onChange={v=>set({globalKey:v==='g',keyRow:-1,edge:-1,node:-1,shown:true})}/>
      <span>{line('实际行','Used row')} {a.net.facts.global?'G':'L'}{a.net.facts.keyPosition+1}</span>
    </div> : s.op!=='head' && <button className="ds-unit-note ds-parallel" type="button" onClick={()=>ui.explain(op.operators[0])}>
      {line('完整模型对应的做法','In the full model')} <CaretRight />
    </button>}
  </>
}

export function Exploration({ui}:UI) {
  switch (ui.lab.s.at) {
    case 'machine': return ui.lab.depth?<DepthControls ui={ui} d={ui.lab.depth}/>:<Machine ui={ui} />
    case 'board': return <Board ui={ui} />
    case 'flow': return <Flow ui={ui} />
    default: return <Neurons ui={ui} />
  }
}
