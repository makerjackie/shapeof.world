import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Card, Slider } from '~/components/experiences/world-kit'
import { imageTokenId, lookupRows, revision, text, vision as visionSpec } from './evidence'
import { miniSpec, sampleRoll, vocabulary } from './mini'
import { records } from './lab'
import { traceText } from './trace'
import { pct, pieceInfo, pretty, sum, visible } from './model'
import type { Session } from './session'
import { Evidence } from './Controls'
import { DepthFacts, Method, type Page } from './DepthFacts'
import { DepthEntry } from './DepthControls'
import { BoardFacts, MachineFacts } from './MachineFacts'
import { MiniBudget, FlowFacts, WireFacts } from './NetworkFacts'
import { Learn, Library, Principle } from './Operators'
import { operators } from './evidence/operators'
import { tr } from './pathway'
import './styles/microscope.css'

interface Props { ui: Session }
const snapshot = 'https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/tree/' + revision
const vector = (v: readonly number[]) => v.map(x => x.toFixed(3)).join('  ')

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="ds-fact"><span>{label}</span><b>{children}</b></div>
}

export function Inspector({ ui }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { close, lab, w, copy: { line } } = ui
  const { s, input } = lab
  const item = input.tokens[input.selected]
  const [page,toPage]=useState<Page>(s.depth===4?'wire':s.depth===2?'experts':s.depth===3?'output':'layers')
  const change=(next:Page)=>{
    toPage(next)
    const card=dialog.current?.querySelector<HTMLElement>('.wk-card')
    if(card)card.scrollTop=0
    dialog.current?.querySelector<HTMLButtonElement>('[data-page="'+next+'"]')?.focus({preventScroll:true})
  }
  useEffect(() => {
    const node = dialog.current!
    const prev = document.activeElement
    node.showModal()
    node.querySelector('button')?.focus({preventScroll:true})
    return () => {
      node.close()
      if (prev instanceof HTMLElement && prev.isConnected) prev.focus({ preventScroll:true })
    }
  }, [])
  useEffect(() => {
    const card = dialog.current?.querySelector<HTMLElement>('.wk-card')
    if (card) card.scrollTop=0
    if (ui.topic) dialog.current?.querySelector<HTMLElement>('.ds-back-facts')?.focus({preventScroll:true})
    else dialog.current?.querySelector<HTMLButtonElement>('.wk-card-head button')?.focus({preventScroll:true})
  },[ui.topic])
  const code = ui.topic ? tr(lab.lang,operators[ui.topic].name) : lab.depth ? line('查看 40 层计算','Inspect a 40-layer pass') : s.at === 'tokens' ? 'ID ' + item.id : w[s.at]
  return <dialog ref={dialog} className="ds-dialog" data-experience-overlay="true" aria-label={w.info}
    onCancel={e => {e.preventDefault(); close()}} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <Card kicker={'DeepSeek-V4.1-Flash  ·  ' + w.info} title={code} onClose={close} closeLabel={w.close}>
      {ui.topic ? <Principle key={ui.topic} ui={ui} id={ui.topic}/> : <>
      {lab.depth?<DepthFacts ui={ui} d={lab.depth} page={page} change={change}/>:<Facts ui={ui} />}
      <Library ui={ui}/>
      <details>
        <summary>{w.appendix}</summary>
        <Architecture ui={ui} />
      </details>
      <details>
        <summary>{w.method}</summary>
        {lab.depth?<Method ui={ui} d={lab.depth}/>:<>
        <Evidence type="mini">{w.mini}</Evidence>
        <p>{line('本机运行的微型因果模型采用 12 维向量，1 个编码块、1 个解码块、单头注意力。每个片段从 8 个专家中选 2 个，另有 1 个共享专家。',
          'This local model has 12 dimensions, one causal encoder block, one decoder block and a single head. It selects two of eight experts plus one shared expert.')}</p>
        <p>{line('局部窗口为 128，文本另选 8 个以内的全局位置。两路共用一次 softmax，画面把同一位置的权重相加。图像用亮度代替特征，并减小重复格点的影响。',
          'The local window has 128 slots. Text can also attend to up to eight global entries. Both paths share one softmax. We sum weights by position and downweight repeated image swatches.')}</p>
        <p>{line('每种语言用 17 段自制短语拟合线性输出，词表只含 6 个候选。多接几步可能不通顺。温度只改变分布。注意力反映一次加权，不能单独解释输出。',
          'A linear readout learns from 17 short phrases per language. Six possible endings limit fluency. Temperature changes only the distribution. Attention alone cannot explain an output.')}</p>
        <MiniBudget ui={ui}/>
        <code>d = {miniSpec.width} · k = {miniSpec.global} · MoE {miniSpec.experts} → {miniSpec.active} + {miniSpec.shared}</code>
        </>}
      </details>
      <Trace ui={ui} />
      <details>
        <summary>{w.source}</summary>
        <p>{line('配置与分词来自同一固定版本。未取得完整权重、内部激活、真实专家选择、回答概率或商业服务日志。权重索引只能核对结构。',
          'Configuration and token IDs come from one snapshot. Full weights, activations, routes, probabilities and serving logs are unavailable. Tensor names verify structure only.')}</p>
        <p>{line('青绿是编码器，蓝紫是解码器，琥珀色跟随选中项。距离、运动速度和材质用于示意。短音把选择位置、聚合与采样概率映射为音高变化，可随时静音。',
          'Teal marks the encoder, violet the decoder and amber the selection. Distance, speed and material are illustrative. Optional sound maps selections, aggregation and sampling probabilities to pitch.')}</p>
        <code>{revision}</code>
        <a href={snapshot} target="_blank" rel="noreferrer">{w.sourceCode} ↗</a>
        <a href="https://arxiv.org/abs/2609.19969" target="_blank" rel="noreferrer">{w.report} ↗</a>
      </details>
      </>}
    </Card>
  </dialog>
}

/** Use the same reference as the rendered ticks. Keep unrounded values for the difference. */
function Coordinates({ ui }: Props) {
  const { lab: { scene, step }, copy: { line, activeLabel, referenceLabel } } = ui
  const ref = scene.reference
  if (!ref) return null
  return <section className="ds-coordinates">
    <details>
      <summary>{line('逐根核对右侧 H 的金刻度', 'Check the gold marks on H')}</summary>
      <p>{line('从左到右依次编号。柱子和短刻度共用零线，向下为负。左侧 E 按同一编号查表，各维相同。',
        'Read left to right. Bars and marks use the same zero line. Down is negative. The two E vectors match because the ID is the same.')}</p>
      <table>
        <thead><tr><th scope="col">H</th><th scope="col">{activeLabel}</th><th scope="col">{referenceLabel}</th>
          <th scope="col">{line('相差', 'Abs. gap')}</th></tr></thead>
        <tbody>{step.hidden.map((v,i) => <tr key={i}>
          <th scope="row">{i+1}</th><td>{v.toFixed(3)}</td><td>{ref.hidden[i].toFixed(3)}</td>
          <td>{Math.abs(v - ref.hidden[i]).toFixed(3)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </section>
}

/** Both rows refer to the shared ending, even when an earlier query is selected. */
function Endings({ ui }: Props) {
  const {lab: { lang, s, compare, anchor, input, slots }, w, copy:{line}, alter} = ui
  if (!compare) return null
  const current = { candidates:compare.now, gate:anchor.gate, size:input.end+1 }
  const other = { candidates:compare.then, gate:compare.other.gate, size:compare.altIds.length }
  const sides = s.scene === 0 ? [current, other] : [other, current]
  const same = current.gate.selected.every(id=>other.gate.selected.includes(id))
  const single = current.size === 2 && other.size === 2
  const labels = [w.fruit,w.phone]
  return <section className="ds-contrast">
    <p>{line('两句末尾「苹果」的欧氏距离，0 表示相同。', 'Euclidean distances between the two “▁bank” vectors. Zero means identical.')}</p>
    <Row label={w.entry}>ΔE = {compare.before.toFixed(6)}</Row>
    <Row label={w.hidden}>ΔH = {compare.after.toFixed(6)}</Row>
    <Row label={line('两个句尾的位置', 'Final token positions')}>{sides.map(({size},i)=>labels[i] + ' ' + (slots+size)).join('  /  ')}</Row>
    <p>{current.size === other.size
      ? line('现在两边的句尾位置一致，可以单看前文内容的影响。', 'The two endings have matching positions. Compare the earlier words in isolation.')
      : line('两句的前文和长度都变了。各留一个相邻片段，可以把句尾对齐。', 'The words and lengths both differ. Keep one preceding token on each side to align the endings.')}</p>
    <button type="button" className="ds-match" aria-pressed={single}
      onClick={()=>alter({ cut:single ? 0 : input.raw.ids.length-2, shown:true })}>
      {single ? line('恢复两句的全部前文', 'Restore both full prefixes') : line('对齐位置 · 各留一个前词', 'Match positions · keep one earlier token')}
    </button>
    <details>
      <summary>{line('对照两个句尾的 6 项分布', 'Compare all six next-token probabilities')}</summary>
      <table>
        <thead><tr><th scope="col">T = {s.temp.toFixed(2)}</th>{labels.map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{vocabulary[lang].map(v=><tr key={v.id}>
          <th scope="row">{visible(v.text)}</th>
          {sides.map(({candidates:c},i)=>{
            const item=c.find(x=>x.id===v.id)!
            return <td key={i} data-best={item.id===c[0].id}>{pct(item.p)}</td>
          })}
        </tr>)}</tbody>
      </table>
      {sides.map(({gate},i)=><Row key={i} label={labels[i]}>{gate.selected.map((id,j) => '#' + id + ' × ' + gate.weights[j].toFixed(3)).join('  ')}</Row>)}
      <p>{same
        ? line('这里两边选中的是同一组微型专家。还可比较次序、权重和最终分布。', 'Both use the same miniature experts here. Check their order, weights and output distributions.')
        : line('这里选中的微型专家有差异。编号只代表位置，没有预设的学科含义。', 'The miniature selections differ here. The indices do not denote topics.')}</p>
    </details>
  </section>
}

function ImageEffect({ ui }: Props) {
  const { lab: { imageEffect, imageWeight, input }, w, copy: { line } } = ui
  if (!imageEffect) return null
  const { entry, delta, without, withImage } = imageEffect
  const label = visible(input.tokens[input.selected].text)
  return <>
    <Evidence type="mini">{w.mini} · {line('只改图像前缀', 'Toggle the image prefix')}</Evidence>
    <Row label={label + line(' 对图像的注意力', ' → image attention')}>{pct(imageWeight)}</Row>
    <Row label={line('前置图片后的距离', 'With image vs text alone')}>ΔE {entry.toFixed(4)} · ΔH {delta.toFixed(4)}</Row>
    <Row label={line('接', 'Next') + ' “' + visible(withImage.text) + '”'}>{pct(without.p)} → {pct(withImage.p)}</Row>
    <p>{line('固定文本 ID，分别算纯文字和图文。图像前缀也会改变文字的位置。这里用亮度代替视觉特征，数值差不能说明模型认出了什么。',
      'The same text IDs run first alone, then after the image. Their positions shift too. The miniature model reads brightness. The difference cannot tell us what an image contains.')}</p>
  </>
}

function OpeningMap({ui}:Props) {
  const {lab:{scene,step,choices},copy:{line},w}=ui
  if(!scene.explore?.entrance)return null
  const items=[
    ['E',line('固定嵌入','Embedding')],['X',line('加入局部记忆','With local memory')],
    ['C0',line('编码注意力','Encoder attention')],['Enc',line('编码输出','Encoder output')],
    ['C1',line('解码注意力','Decoder attention')],['Dec',line('解码输出','Decoder output')],
    ['8 → 2',line('选择专家','Routing')],...step.gate.selected.map(id=>['#'+id,line('入选专家','Routed expert')]),
    ['S',line('共享专家','Shared expert')],['Σ → H',line('汇合与归一化','Mix and normalize')],
    ['z',line('读出分数','Score')],['ID',line('抽样','Draw')],
  ]
  return <section className="ds-entrance-map">
    <Evidence type="mini">{w.mini} · {line('编码 1 层，解码 1 层','1 encoder + 1 decoder')}</Evidence>
    <p>{line('每组 12 个球记录一个向量。青色为正，珊瑚色为负。金圈标出入选的专家和得分最高的候选。','Each group of twelve spheres is a vector. Teal means positive, coral negative. Gold rings mark the selected experts and the leading candidate.')}</p>
    <div className="ds-eval"><span>{line('小词表首选','Top of the small vocabulary')}</span>
      <b>{visible(choices[0].text)} · {pct(choices[0].p)}</b>
    </div>
    <p>{line('这里只展开后半段。按顺序点开前面的缩写，查看每一步的输入和输出。','The diagram expands the later steps. Select any abbreviation below to inspect its inputs and outputs.')}</p>
    <div className="ds-chips">{items.map(([abbr,name],i)=>
      <button type="button" key={abbr} data-point={i} onClick={()=>ui.onPick('module',i)}>{abbr} · {name}</button>)}</div>
    <DepthEntry ui={ui}/>
    <p>{line('小模型用固定的教学系数，输出头由 17 句短语拟合。40 层实验仅计算文字，另有自己的输出头。',
      'The example uses fixed coefficients and a head fitted on 17 phrases. The 40-layer experiment uses text only and its own readout.')}</p>
  </section>
}

function Facts({ ui }: Props) {
  const { w, lab, set, copy:{line} } = ui
  const { s, position, lang, input, step, choices, compare, attention, slots, imageWeight, vision, cell,
    imageSlot, ced, layer, sparse, gate, expert, rank } = lab
  if (s.at==='machine') return <MachineFacts ui={ui}/>
  if (s.at==='board') return <BoardFacts ui={ui}/>
  if (s.at==='flow') return <FlowFacts ui={ui}/>
  if (s.at==='neurons') return <WireFacts ui={ui}/>
  const p = input.tokens[input.selected]
  const span = input.selected <= input.end ? pieceInfo(lang, s.scene, input.cut + input.selected) : null
  const selectedRows = lookupRows(step.ngram, layer.id === 1 ? 1 : 14)
  if (s.at === 'tokens' && span) return <>
    <OpeningMap ui={ui} />
    <Evidence type="verified">{w.tokenized} · tokenizers 0.23.3</Evidence>
    <Row label={w.plain}>{input.raw.text}</Row>
    <Row label={w.select}>“{visible(p.text)}” · {p.id}</Row>
    <Row label={w.position}>{position + 1} · {line('索引', 'index')} {position}</Row>
    <Row label={w.chars}>[{span.lo}, {span.hi})</Row>
    <Row label={'UTF-8 ' + w.bytes}>[{span.start}, {span.end})</Row>
    <code>{span.hex}</code>
    <p>{line('区间从 0 起，右端不含。字符与字节按原文计，位置另计前置的图像序列。这里是裸文本，没有自动加特殊 token。',
      'Spans start at zero and exclude the right endpoint. Bytes and characters refer to the original text. Positions include any image prefix. Plain text adds no special tokens.')}</p>
    {lang === 'en' && <p>▁ represents the leading space. “bank” by itself has ID 29762. “▁bank” has ID 6939.</p>}
    <p>{line('对话模板还会插入角色与控制标记。图文演示单独在句首加图像占位符，随后将它展开。', 'Chat templates add role and control tokens. Our image experiment expands a single placeholder before the sentence.')}</p>
  </>
  if (s.at === 'context' && compare) return <>
    <Evidence type="mini">{w.mini} · {visible(p.text)} · ID {p.id}</Evidence>
    <Row label={line('此处可见', 'Visible here')}>{position + 1} / {lab.run.steps.length}</Row>
    <p>{line('下方弧线粗细按当前片段分给每个位置的注意力绘制。这里只裁去开头的 ID，不改写剩下的片段。',
      'The width of each arc below the token maps to attention from the selected token. Trimming removes leading IDs and keeps the remaining pieces intact.')}</p>
    {slots > 0 && <Row label={w.imageSpan}>{pct(imageWeight)}</Row>}
    <div className="ds-weights">{input.tokens.map((t,i) =>
      <div key={i}><span>{visible(t.text)}</span><b>{pct(attention[i])}</b></div>)}</div>
    <Row label={w.experts}>{step.gate.selected.map((id,i) => '#' + id + ' × ' + step.gate.weights[i].toFixed(3)).join('  ')}</Row>
    <code>E = [{vector(step.embedding)}]</code>
    <code>H = [{vector(step.hidden)}]</code>
    <Coordinates ui={ui} />
    <Endings ui={ui} />
    {s.future && <Row label={line('只改后文重新计算', 'Fresh pass without full stop')}>ΔH = {compare.suffix.toFixed(8)}</Row>}
    <ImageEffect ui={ui} />
  </>
  if ((s.at === 'crop' || s.at === 'merge') && vision && cell && imageSlot != null) {
    const {grid:g} = vision
    return <>
      {s.at === 'merge' && <ImageEffect ui={ui} />}
      <Evidence type="verified">{w.verified} · plan_image_grid</Evidence>
      <Row label={line('原图 → 裁后', 'Original → crop')}>{vision.original.join(' × ')} → {vision.cropped.join(' × ')} px</Row>
      <Row label={line('缩放并填灰边', 'Resized and padded')}>{g.width} × {g.height} px</Row>
      <Row label={line('14 px 图块（行 × 列）', '14 px patches (rows × cols)')}>{g.height / 14} × {g.width / 14}</Row>
      <Row label={line('合并后（行 × 列）', 'Grouped (rows × cols)')}>{g.h} × {g.w}</Row>
      <code>{g.h} × ({g.w} + 1) + 2 = {slots}</code>
      <p>{line('每行后多一个换行，整段前后再加起止。所有图像位置共用同一 ID。首个文本位置的零起索引等于图像长度。',
        'Each row has a separator. Start and end add two more slots. They all share one image ID. The zero-based index of the first text token equals the image length.')}</p>
      <Row label={'#' + imageSlot}>{imageTokenId} · type {vision.types[imageSlot]}</Row>
      <Row label={'#' + slots}>{input.tokens[0].id} · type −1</Row>
      <p>{line('小图低于 295,936 像素会先放大，再对齐 14 的倍数。超过 1,024 个位置会重算尺寸。裁得更窄，有时反而会多出一行。',
        'Images below 295,936 pixels are enlarged before alignment to 14. Over 1,024 slots, the plan is resized again. A narrower crop can add a row.')}</p>
      <Evidence type="architecture">{w.architecture} · vision.py → model.py</Evidence>
      <p>{line('32 层视觉编码器先看图，连接器将 3 × 3 块投影成一行特征，不足补零。merge_image_embeddings 用视觉特征覆盖格点，起止与换行用学习向量。',
        'A 32-layer vision encoder feeds an aligner. It zero-pads incomplete 3 × 3 groups. merge_image_embeddings places features in cells and learned vectors at delimiters.')}</p>
      <Evidence type="mini">{w.mini} · {line('近似亮度', 'Approximate luminance')}</Evidence>
      <Row label={w.imageCell + ' #' + cell.slot}>{vision.features[cell.slot].toFixed(5)}</Row>
      <p>{line('样图按覆盖面积取每块的平均亮度，本地图片由浏览器缩放。灰边计入亮度。按下式映射到 −1 至 1，再对 3 × 3 块取均值，缺块补 0。深蓝到薄荷绿表示由暗到亮。图只留在本页内存里，不做识别。',
        'The drawing uses area averages. Your browser resizes local images. Gray borders count toward patch luma. Scale to [−1, 1], then average each 3 × 3 group with zero padding. Dark blue to mint means dark to bright. The image stays in memory. No recognition runs here.')}</p>
      <code>Y′ = (0.2126 R + 0.7152 G + 0.0722 B) / 127.5 − 1</code>
    </>
  }
  if (s.at === 'ced') return <>
    <Evidence type="architecture">{w.architecture} · CED</Evidence>
    {s.long ? <p>{line('长文是独立的 4096 位置算例。','The long document is a separate example with 4,096 positions.')}</p>
      : !!slots && <p>{line('首次读入要包括完整的图像段。当前分界最低为 ','The first prefill needs the whole image span. Its minimum here is ')}{slots}{line(' 位。局部重放的起点可以落在图像中间。',' positions. Local replay can begin inside the span.')}</p>}
    <p>{line('前 20 层是因果编码器。解码器从其末端状态投影全局 KV，每个解码层另存局部滑窗。新 token 仍走完 40 层。',
      'The first 20 layers form a causal encoder. Its final states supply decoder global KV. Each decoder layer keeps a separate local window. Each new token visits all 40 layers.')}</p>
    <p>{line('图中 E 和 D 后的数字，分别是读入时通过完整编码块和解码块的位置数。青色新读，琥珀色重放，暗色跳过。上方总尺含续写，下方 128 格是局部窗口。',
      'E and D count prompt positions passing through full encoder and decoder blocks. Teal means new, amber replayed and dark skipped. The top ruler includes continuation. The bottom 128 slots form a local window.')}</p>
    <Row label={line('解码器全局 KV', 'Decoder global KV')}>{pretty(ced.decoderGlobal)}</Row>
    <Row label={line('已复用 / 新投影', 'Reused / new')}>{pretty(ced.reusedGlobal)} / {pretty(ced.newGlobal)}</Row>
    <Row label={line('编码器局部重放', 'Encoder window replay')}>{ced.encoderReplay}</Row>
    <Row label={line('解码器末尾重放', 'Decoder tail replay')}>{ced.replay}</Row>
    <Evidence type="illustration">{line('按完整层通过次数估算', 'Estimated full block visits')}</Evidence>
    <Row label={line('论文路径 · 读入', 'Paper · prefill')}>{pretty(ced.optimizedPrefill)}</Row>
    <Row label={line('参考实现 · 读入', 'Reference · prefill')}>{pretty(ced.referencePrefill)}</Row>
    <Row label={line('两者续写', 'Decode in either case')}>{pretty(ced.decodeVisits)}</Row>
    <code>{ced.encoder} × 20 + {ced.replay} × 20 + {ced.decode} × 40 = {pretty(ced.optimized)}</code>
    <p>{line('按位置 × 完整层计，省略投影等额外成本。有界重放是近似优化。参考代码默认逐层处理提示，不代表服务器日志。',
      'Units count tokens × whole blocks. Extra projections are excluded. Bounded replay is approximate. The reference loops through all layers and does not report server activity.')}</p>
    <p>{line('报告列主干 552B，Engram 参数另计 196B。长提示预填充约激活 8B，解码约 16B 每 token。B 表示十亿个参数，不能直接换算成耗时或显存。',
      'The report lists a 552B backbone and 196B Engram parameters separately. About 8B parameters per token are active for long prefill and 16B for decoding. These counts do not measure latency or memory use.')}</p>
  </>
  if (s.at === 'sparse') return <>
    <Evidence type="architecture">{w.architecture} · CSA2</Evidence>
    <Row label={w.byLayer}>{layer.id + 1} / 40 · L{layer.id} · {layer.kind}</Row>
    <Row label="KV / IDX">{layer.kv === null ? w.localOnly : 'L' + layer.kv + ' / L' + layer.index}</Row>
    <p>{line('L 从 0 起。Full 写主 KV 和索引键，再选位置。Reindex 共用这些键，自己重选位置。Reuse 连上次选中的位置也复用。所有层各有局部滑窗。',
      'L starts at zero. Full writes main KV and index keys, then selects positions. Reindex shares keys and selects again. Reuse also keeps the selection. Every layer has a local window.')}</p>
    <p>{line('解码器 L20 扫描全局索引，最多保留 2,048 个候选块，每块 8 个位置，包括最新块。后面的重选限在这个池内。Full 同样只取最多 512 个全局位置。',
      'Decoder L20 scans index keys and keeps up to 2,048 blocks of eight including the newest. Later reindexing uses that pool. Even Full attends to at most 512 global entries.')}</p>
    <Evidence type="illustration">{w.illustration} · {line('周期性线索算例', 'Repeating-cue example')}</Evidence>
    <Row label={w.local}>[{sparse.start}, {sparse.end})</Row>
    <Row label={w.global}>{pretty(sparse.hits.length)} / {pretty(sparse.available)}</Row>
    <Row label={w.pool}>{sparse.blocks ? pretty(sparse.candidates) : '—'}</Row>
    <Row label={w.needle + ' #42'}>{sparse.found ? w.hit : w.miss}</Row>
    <p>{line('从上到下看全长、已读范围、T 42 附近的 15 个压缩组和末端 128 格。T 42 表示第 43 个位置。每 2,048 个压缩位置重复一次线索，模拟相似段落的干扰。入选只说明能看见，无法保证答对。',
      'From top to bottom, read the whole span, folded prefix, 15 groups near T 42 and the last 128 slots. T 42 is position 43. A cue repeats every 2,048 compressed positions. Access does not guarantee a correct answer.')}</p>
    <p>{line('压缩主 KV 用 FP4，每 16 通道共用一个 E4M3 缩放值。报告的 890 字节/token 只计特定配置的全局 KV，排除滑窗、权重和工作区。',
      'Main KV uses FP4 with an E4M3 scale per 16 channels. The reported 890 bytes/token covers global KV for the specified configuration only. Windows, weights and workspaces are excluded.')}</p>
  </>
  if (s.at === 'moe') return <>
    <Evidence type="architecture">{w.architecture} · Gate.forward</Evidence>
    <Learn ui={ui} ids={['route','softplus','silu','swiglu']}/>
    <p>{line('对文本先算 s = √softplus(z)。按 s + b 的前六名挑专家，再取入选者原分 s 归一化并乘 1.5。图像位置有另一套挑选偏置。',
      'For text, s = √softplus(z). The six highest s + b scores win. Normalize their original s values, then multiply by 1.5. Image slots use separate selection biases.')}</p>
    <Evidence type="mini">{w.mini} · {line('独立门控算例', 'Separate worked gate')}</Evidence>
    <Row label={w.expert}>#{expert} · {rank < 0 ? w.idle : w.chosen}</Row>
    <Slider label={w.expert} min={0} max={383} step={1} value={expert} onChange={id => set({expert:id}, 'expert', id / 383)} />
    <Row label={w.score}>{gate.scores[expert].toFixed(6)}</Row>
    <Row label="b">{gate.bias[expert].toFixed(6)}</Row>
    <Row label="s + b">{(gate.scores[expert] + gate.bias[expert]).toFixed(6)}</Row>
    <code>Σs = {sum(gate.selected.map(i => gate.scores[i])).toFixed(6)}{'\n'}w = {rank < 0 ? '0' : '1.5 × s / (Σs + 1e−20) = ' + gate.weights[rank].toFixed(6)}{'\n'}Σw = {sum(gate.weights).toFixed(6)}</code>
    <p>{line('384 格用微型状态做独立投影。柱高随挑选分升降，线宽随权重变化。共享专家另算。编号没有固定学科含义，拖偏置不改变微型模型的 8 选 2 路径。',
      'The 384 columns use a separate projection of the miniature state. Height follows rank score, line width follows weight. One shared expert runs separately. IDs have no assigned topics. This bias control leaves the 8-way mini model unchanged.')}</p>
  </>
  if (s.at === 'engram') return <>
    <Evidence type="verified">{w.verified} · Engram L{s.layer}</Evidence>
    <Learn ui={ui} ids={['engramHash','engram','sigmoid']}/>
    <code>ID  {step.ngram.join(' → ')}</code>
    <p>{line('从当前词往回取 2、3、4 个相邻片段。每种长度有 8 个哈希头。以下是公开规则算出的零起行号，未读取表值。',
      'Look back two, three and four tokens, including this token. Each order has eight hash heads. These zero-based addresses follow public rules. Table values are unavailable.')}</p>
    {[2,3,4].map((n,i) => <code key={n}>{n}-gram · {selectedRows.slice(i*8, (i+1)*8).join('  ') || '—'}</code>)}
    <p>{line('查表使用规范化压缩后的编号。图像阻断词组，缺失位置补齐。它查的是模型内的表，与专家、KV 缓存和网络搜索各自独立。',
      'Lookup uses normalized, compressed IDs. Images break the sequence and missing neighbours are padded. The table is independent of expert routing, KV caching and web search.')}</p>
    <Evidence type="mini">{w.mini} · {line('小表演算', 'Tiny tables')}</Evidence>
    <Row label={w.buckets}>{step.buckets.join(' / ')}</Row>
    <Row label={w.gate}>{step.memoryGate.toFixed(6)}</Row>
    <p>{line('三张小表各有一个头。行号连续排列，二元为 0–30，三元为 31–67，四元为 68–108。小模型用键与当前向量的匹配程度控制门值。完整检查点的门值不可用。',
      'Three tiny tables have one head each. Their addresses are consecutive. Bigrams use rows 0–30, trigrams 31–67, and four-token groups 68–108. A key match controls a scalar gate. The full model’s gate is unavailable.')}</p>
  </>
  return <>
    <Evidence type="mini">{w.mini} · {line('候选分布', 'Next-token distribution')}</Evidence>
    {choices.map(c => <Row key={c.id} label={visible(c.text) + ' · ' + c.id}>{c.logit.toFixed(4)} → {pct(c.p)}</Row>)}
    <code>{s.temp ? 'p = softmax(logits / ' + s.temp.toFixed(2) + ')' : 'T = 0 → argmax(logits)'}</code>
    <Row label="Σp">{sum(choices.map(x => x.p)).toFixed(8)}</Row>
    <Row label={w.seed}>{s.seed} → u = {sampleRoll(s.seed).toFixed(5)}</Row>
    <p>{line('百分比取近似值。按图中顺序累加未舍入的概率，越过 u 的第一项被抽中。手选可覆盖结果。接回后保留原 ID，不重新分词。',
      'Percentages are rounded. Add the unrounded probabilities in display order. The first total above u wins. You can override it. Appending keeps existing IDs without retokenizing.')}</p>
    <p>{line('固定种子复演的是此处的抽样。参考实现用 Gumbel-max，默认生成示例逐 token 自回归采样。',
      'The seed replays this local sampler. Reference code uses Gumbel-max and the default example samples autoregressively, one token at a time.')}</p>
  </>
}

function Architecture({ui}: Props) {
  const { w, copy:{line} } = ui
  return <>
    <Evidence type="architecture">{w.architecture} · config.json</Evidence>
    <Row label={w.byLayer}>20 + 20 · {text.num_hidden_layers}</Row>
    <Row label={line('宽度 / 头数', 'Width / heads')}>{text.hidden_size} / {text.num_attention_heads}</Row>
    <Row label={line('最大位置数', 'Max positions')}>{pretty(text.max_position_embeddings)}</Row>
    <Row label="KV">{text.kv_source_layer_ids.join(' · ')}</Row>
    <Row label="IDX">{text.index_source_layer_ids.join(' · ')}</Row>
    <Row label="Engram">{text.engram_layer_ids.join(' · ')}</Row>
    <p>{line('上面是从 0 开始的主干层号。视觉编码器和附加预测层单独计数。', 'Layer indices above start at zero. Vision and prediction layers are counted separately.')}</p>
    <Row label="ViT / DSpark">{visionSpec.num_hidden_layers} / {text.num_nextn_predict_layers}</Row>
    <p>{line('Single-Pass mHC 在四条残差流之间混合信息。DSpark 有 3 个附加预测层，每层从 128 个路由专家选 3 个。它提出 5 个草稿位置，置信度帮助安排验证，只有通过验证的片段才可采纳。',
      'Single-Pass mHC mixes four residual streams. DSpark has three additional prediction layers, each selecting three of 128 routed experts. Confidence schedules verification across five draft positions. Only verified tokens are accepted.')}</p>
    <p>{line('参考实现提供草稿前向路径。默认生成示例没有启用该加速流程。', 'The reference includes a draft forward pass. Default generation leaves this acceleration path unused.')}</p>
  </>
}

function Trace({ui}: Props) {
  const [open, setOpen] = useState(false)
  const rows = open ? records(ui.lab) : []
  return <details className="ds-trace" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{ui.w.numbers}</summary>
    <p>{ui.copy.line('展开一行，核对输入、位置和单位。# 位置、L 主干层、mL 微型层均从 0 起。小数显示至多 8 位有效数字。',
      'Expand any row for its input, position and units. Positions (#), backbone layers (L) and miniature layers (mL) start at zero. Decimals show up to eight significant figures.')}</p>
    {rows.map(r => {
      const {title, note, level, numbers} = traceText(r, ui.lab.lang)
      return <details className="ds-record" key={r.order} data-operation={r.operation}>
        <summary>{String(r.order).padStart(2, '0')} · {title} · {r.values.length}</summary>
        <Evidence type={r.source}>{ui.w[r.source]}</Evidence>
        <p>{note}</p>
        <code>{r.input} · #{r.position}{level}{'\n'}{r.operation} · {r.unit}</code>
        <code>{numbers}</code>
      </details>
    })}
  </details>
}
