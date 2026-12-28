import { ArrowRight, CaretRight } from '@phosphor-icons/react'
import { Evidence } from './Controls'
import { expertParams, layerParams, modelParams, reportedParams } from './evidence/anatomy'
import { layerNote, unitName } from './inside'
import { pretty } from './model'
import { Learn } from './Operators'
import { Ledger } from './Matrix'
import { FIRST, VISION, HEAD, DRAFT, isBlock, machineWeight, scaleOf, tr, unitAt } from './pathway'
import type { Session } from './session'
import { operatorAt } from './walker'

type UI={ui:Session}

function Bars({rows,total}: {rows:[string,number][];total:number}) {
  return <div className="ds-breakdown">{rows.filter(([,n])=>n>0).map(([label,n])=>
    <div className="ds-proportion" key={label}>
      <span>{label}</span><span><i style={{width:(100*n/total)+'%'}}/></span><b>{pretty(n)}</b>
    </div>)}</div>
}

function Inventory({ui}:UI) {
  const {lab:{s,unit,layer},copy:{line}}=ui
  const p=layerParams(s.layer)
  const m=modelParams
  return <>
    <p>{line('下表按配置和源码中的矩阵形状推算。每格计一个标量，包括偏置和归一化参数。量化元数据、工作区和缓存另计。',
      'Estimates below count logical scalars from configured tensor shapes, including biases and normalization. Quantization metadata, workspaces and caches are separate.')}</p>
    {isBlock(unit) && <>
      <div className="ds-eval"><span>L{layer.id} · {layer.kind}</span><b>{pretty(p.total)}</b></div>
      <Bars total={p.total} rows={[
        [line('路由专家','Routed experts'),p.routed],
        [line('共享专家','Shared expert'),p.shared],
        [line('路由门','Router'),p.router],
        ['Q',p.q],[line('局部 KV','Local KV'),p.localKV],[line('全局 KV','Global KV'),p.global],
        [line('索引','Indexer'),p.index],[line('输出投影','Output'),p.output],['sink',p.sink],
        ['mHC',p.mhc],['RMS',p.norm],[line('条件记忆表','Engram table'),p.engramTable],[line('记忆投影等','Engram maps'),p.engramProjection],
      ]}/>
      <p>{line('本层有 384 个路由专家和 1 个共享专家。一个位置读其中 6 + 1 组矩阵。下式只数专家内部的权重。','This layer holds 384 routed experts and one shared expert. One token uses 6 + 1 of them. The count below covers their matrices alone.')}</p>
      <code>3 × 5120 × 2304 = {pretty(expertParams)}{'\n'}7 × {pretty(expertParams)} = {pretty(p.activeExperts)}</code>
    </>}
    <h4>{line('按模块分开计数','Logical parameters by module')}</h4>
    <Bars total={m.total} rows={[
      [line('文字嵌入','Embeddings'),m.embedding],
      [line('编码器','Encoder'),m.encoder],
      [line('解码器','Decoder'),m.decoder],
      [line('归一化与词头','Final norm + head'),m.head+m.finalNorm],
      ['Engram',m.engram],[line('视觉与合流','Vision and join'),m.vision],['DSpark',m.draft],
    ]}/>
    <p>{line('前四项是语言主干。条件记忆包括查表和投影，单列后不会再算进主干。共享权重只计一次。图条长度按各自表内总数线性缩放，小项请看数字。',
      'The first four entries make up the language backbone. Engram includes tables and projections, counted separately. Shared tensors count once. Bar lengths use a linear scale within each table. Read small entries by number.')}</p>
    <code>{line('语言主干','Backbone')} ≈ {pretty(m.language)}{'\n'}Engram ≈ {pretty(m.engramTable)} + {pretty(m.engramProjection)}</code>
    <p>{line('这些估算与报告的约数口径有差别。固定版本的权重索引可核对名称和分片，不能直接给出权重值或激活。','The report uses rounded figures with its own scope. The snapshot index verifies names and shards. It supplies no weight values or activations.')}</p>
  </>
}

function Stations({ui}:UI) {
  const {lab:{lang,unit,parts,partIndex,s},go}=ui
  return <div className="ds-stations">{parts.map((p,i)=>
    <button type="button" key={i} data-part={i} aria-pressed={s.at==='board'&&i===partIndex}
      onClick={()=>go('board',{...unitAt(unit),part:i,shown:true})}>
      <span>{i+1} · {tr(lang,p.name)}</span>
      <b>{p.parameters?scaleOf(p.parameters):'—'}</b><CaretRight />
    </button>
  )}</div>
}

function LayerJump({ui}:UI) {
  const {copy:{line},lab:{unit,s},go}=ui
  return <section>
    <h4>{line('进入任意一层','Open a layer')} · L0–L39</h4>
    <div className="ds-layer-map">
      {Array.from({length:HEAD-FIRST},(_,i)=>
        <button type="button" key={i} data-layer={i} aria-pressed={unit===i+FIRST} aria-label={'L'+i}
          onClick={()=>go('board',{unit:-1,layer:i,part:s.unit===-1?s.part:0,shown:true})}>{i}</button>
      )}
    </div>
    <small>{line('按行从左向右读。前 20 层编码，后 20 层解码。换层时保留正在看的步骤。','Read across the rows. The first 20 layers encode and the last 20 decode. Switch layers to compare the same step.')}</small>
  </section>
}

export function MachineFacts({ui}:UI) {
  const {lab,lab:{lang,s,unit,parts},w,copy:{line},go}=ui
  const here=unitName(unit,lang)
  const reported=reportedParams
  return <>
    <Evidence type="architecture">{w.architecture} · {line('技术报告','Report')} §2.1 / §4.2.1</Evidence>
    <div className="ds-magnitudes">
      <span>{line('语言主干','Backbone')}<b>{line('约 5520 亿','~552B')}</b></span>
      <span>Engram<b>{line('约 1960 亿','~196B')}</b></span>
    </div>
    <div className="ds-eval"><span>{line('每个词元激活的参数','Active per token')}</span></div>
    <div className="ds-compare-load">
      <div className="ds-proportion"><span>{line('长提示 · CED','Long prefill')}</span><span><i style={{width:100*reported.prefill/reported.decode+'%'}}/></span><b>{line('约 80 亿','~8B')}</b></div>
      <div className="ds-proportion"><span>{line('续写','Decode')}</span><span><i style={{width:'100%'}}/></span><b>{line('约 160 亿','~16B')}</b></div>
    </div>
    <p>{line('长提示下，多数位置可省去解码器的完整计算。短提示不超过 128 位时要全部重放。报告的激活量不能直接换算成速度或显存。','Most of a long prompt can bypass full decoder computation. Prompts of up to 128 positions replay in full. These reported counts do not measure speed or memory.')}</p>
    <button type="button" className="ds-match ds-open-unit" onClick={()=>go('board',{shown:true})}>
      {line('拆开 ','Open ')}{here} <ArrowRight />
    </button>
    <div className="ds-eval"><span>{here} · {line('按形状推算','By shape')}</span><b>{pretty(machineWeight(unit))}</b></div>
    <p>{layerNote(lab)}</p>
    <Stations ui={ui}/>
    <small>{line('— 表示没有单独新增的参数。B 表示十亿，M 表示百万。','A dash means no added parameters. B = billion, M = million.')}</small>
    {isBlock(unit) && <Learn ui={ui} ids={['rope','silu','route','mhc','ced']}/>}
    {!isBlock(unit) && <Learn ui={ui} ids={Array.from(new Set(parts.flatMap(p=>p.ops)))}/>}
    <details className="ds-inventory-table">
      <summary>{line('逐项核对参数量','Check every parameter count')}</summary>
      <Inventory ui={ui}/>
    </details>
    <LayerJump ui={ui}/>
    {!s.image && unit===VISION && <p>{line('当前只有文字，视觉支路待用。','This is a text-only run. The visual branch is idle.')}</p>}
  </>
}

export function BoardFacts({ui}:UI) {
  const {lab:{unit,part,partIndex,parts,lang},w,copy:{line},go}=ui
  const sample=part.example
  return <>
    <Evidence type="architecture">{w.architecture} · {unitName(unit,lang)} · {partIndex+1}/{parts.length}</Evidence>
    <div className="ds-eval"><span>{tr(lang,part.name)}</span><b>{part.tag}</b></div>
    <p>{tr(lang,part.why)}</p>
    <code>{part.shape}</code>
    <div className="ds-eval"><span>{line('这里计入的参数','Parameters assigned here')}</span><b>{pretty(part.parameters)}</b></div>
    <Ledger ui={ui}/>
    <h4>{line('点开一项，看公式和它出现的地方','Explore formulas and related modules')}</h4>
    <Learn ui={ui} ids={part.ops}/>
    {part.from.length>0 && <code>{part.from.map(i=>parts[i].tag).join(' , ')} → {part.tag}</code>}
    {sample && <button type="button" className="ds-match ds-try-mini" onClick={()=>go('neurons',operatorAt(sample))}>
      {line('用 12 维小网络演算','Try the 12D example')} <ArrowRight />
    </button>}
    {unit===VISION && <p>{line('逐层重复的运算合计 32 个视觉块。','Repeated operations count all 32 vision blocks.')}</p>}
    {unit===DRAFT && <p>{line('这是可选的预测支路，默认示例没有启用。','This optional branch is idle in the default generation example.')}</p>}
    <details>
      <summary>{line('这一部件的所有步骤','All steps in this component')}</summary>
      <Stations ui={ui}/>
    </details>
    <LayerJump ui={ui}/>
  </>
}
