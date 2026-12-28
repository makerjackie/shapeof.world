import { ArrowBendDownRight, ArrowUUpLeft, CaretRight, DotsThree, Graph, ImageSquare, Shuffle, Stack } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { Action, Slider, Tabs } from '~/components/experiences/world-kit'
import { ContextTabs, Evidence, Range } from './Controls'
import { lookupRows } from './evidence'
import { ANCHOR, MAX_POSITION, MAX_TAIL, pct, pieceInfo, pretty, visible, type Setup } from './model'
import type { Session } from './session'
import { enterDepth } from './DepthControls'
import { Exploration } from './Exploration'

type WithUI = { ui: Session }
function Pieces({ ui }: WithUI) {
  const { lab: { s, input, attention, slots }, w, onPick, alter } = ui
  const { raw, selected, cut, end } = input
  return <div className="ds-sentence" role="group" aria-label={raw.text}>
    {slots > 0 && <button type="button" className="ds-file" title={w.onlyText} aria-label={w.onlyText} onClick={() => alter({ image: false })}><ImageSquare /> −</button>}
    {raw.pieces.map((piece, i) => {
      const at = i - cut, current = selected === at
      return <button type="button" key={i} data-index={i} aria-pressed={current} data-cut={at < 0 || undefined}
        data-future={s.at === 'context' && at > selected || undefined} data-end={at === end || undefined}
        data-joined={ui.lab.lang === 'en' && i > 0 && !piece.startsWith(' ') || undefined}
        aria-label={at < 0 ? w.prefix + ' ' + piece : w.select + ' ' + visible(piece) + ' · ID ' + raw.ids[i]}
        onClick={() => at < 0 ? alter({ cut: i, shown: true }) : onPick('token', at)}>
        <span>{piece}</span>
        {s.at === 'context' && at >= 0 && <i style={{ '--mass': (attention[at] ?? 0) * 100 + '%' } as CSSProperties} />}
      </button>
    })}
    {s.future && <span className="ds-future">{input.tokens.at(-1)?.text}</span>}
  </div>
}

function Reading({ ui }: WithUI) {
  const { lab: { s, input, lang, compare, position, anchor, slots }, w, copy: { line }, alter, set, open } = ui
  const { raw, end, selected, tokens } = input
  const first = s.at === 'tokens'
  const pick = tokens[selected]
  const span = pieceInfo(lang, s.scene, selected + input.cut)
  const rows = compare && [compare.now[0], compare.then[0]].map((result, index) => ({
    result, scene: (index ? 1 - s.scene : s.scene) as 0 | 1,
    gate: (index ? compare.other : anchor).gate,
  })).sort((a,b) => a.scene - b.scene)
  return <>
    <div className="ds-runline">
      <ContextTabs ui={ui} />
      {first ? <span className="ds-path-links">
          <button className="ds-quiet ds-enter-machine" type="button" onClick={()=>ui.go('machine')}
            aria-label={line('查看公开模型结构','View the published architecture')}>
            <Stack />{line('结构图','Map')}
          </button>
          <button type="button" className="ds-inline ds-start-depth" onClick={()=>enterDepth(ui)}
            aria-label={line('运行 40 层文字微型网络','Run the 40-layer text miniature')}>
            {line('运行 40 层','Run 40 layers')}<CaretRight />
          </button>
        </span>
        : <button type="button" className="ds-inline" aria-pressed={s.future} onClick={() => set({ future: !s.future, pick: -1, shown: true })}>
          {s.future ? w.removeAfter : '+ ' + w.after}</button>}
    </div>
    <Pieces ui={ui} />
    {first && !s.shown && s.pick<0 &&
      <button type="button" className="ds-forecast" onClick={()=>ui.go('neurons',{point:11})}>
        <Evidence type="mini">{line('微型实算 · 首选','Mini · top pick')}</Evidence>
        <span className="ds-active-route">{line('专家 ','Experts ')}{ui.lab.step.gate.selected.map(id=>'#'+id).join(' ')} + S</span>
        <span className="ds-winner" aria-live="polite"><b>{visible(ui.lab.choices[0].text)}</b> {pct(ui.lab.choices[0].p)}</span>
        <CaretRight/>
      </button>}
    {first && (s.pick >= 0 || s.shown) &&
      <button type="button" className="ds-peek" onClick={open}>
        <span><b>{visible(pick.text)}</b> · ID {pick.id}</span>
        <span>{w.position} {position + 1}</span>
        <small>{span.end - span.start} B</small>
        <CaretRight />
      </button>}
    {first && <div className="ds-runline ds-gateways">
      {!slots ? <button type="button" className="ds-quiet" onClick={() => ui.go('crop')}><ImageSquare />{line('在前面加张图', 'Add an image')}</button>
        : <button type="button" className="ds-quiet" onClick={() => alter({ image: false })}><ArrowUUpLeft />{w.onlyText}</button>}
      <button type="button" className="ds-inline ds-enter-flow" onClick={()=>ui.go('flow',{point:0})}>
        <Graph />{line('追踪一条连线','Trace a signal')}<CaretRight />
      </button>
    </div>}
    {!first && rows && <>
      <Range name={w.prefix} value={end} min={0} max={raw.ids.length - 1}
        show={end + ' / ' + (raw.ids.length - 1)}
        set={v => alter({ cut: raw.ids.length - 1 - v, shown: true }, 'cut', v / (raw.ids.length - 1))} />
      <div className="ds-comparison">
      <div className="ds-results-title">
        <Evidence type="mini">{line('微型模型 · 句尾最可能接', 'Mini model · likely next token')}</Evidence>
        <small>{line('8 选 2', '2 of 8')} + 1</small>
      </div>
      <div className="ds-results" data-testid="comparison">
        {rows.map(({result:r, scene, gate}) => {
          return <button type="button" data-scene={scene} key={scene} aria-pressed={scene === s.scene}
            onClick={() => scene !== s.scene ? alter({scene, shown:true}) : open()}>
            <span>{scene ? w.phone : w.fruit}</span>
            <b>{visible(r.text)}</b><span>{pct(r.p)}</span>
            <small>{w.experts} {gate.selected.join(' · ')}</small>
          </button>
        })}
      </div>
      </div>
    </>}
  </>
}

function ImageInput({ ui }: WithUI) {
  const { w, lab: { s, local, vision, cell, slots, imageSlot, input }, status, copy: { line }, set, alter, load } = ui
  const file = useRef<HTMLInputElement>(null)
  if (!vision || !cell) return null
  const { grid, cropped } = vision
  const crop = s.at === 'crop'
  const slotsText = [w.imageOpen, w.imageCell, w.imageRow, w.imageClose]
  return <>
    {crop ? <>
      <div className="ds-runline">
        <input hidden type="file" ref={file} aria-label={w.file} accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/heic"
          onChange={e => {
            const selected = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (selected) void load(selected)
          }} />
        <Action outline icon={ImageSquare} onClick={() => file.current?.click()}>{w.file}</Action>
        {local && <button type="button" className="ds-inline" onClick={() => void load()}>{w.builtin}</button>}
        <span className="ds-subtle">{cropped.join(' × ')} px</span>
      </div>
      <p className="ds-subtle" role="status">{status === 'error' ? w.noFile : status === 'loading' ? w.wait : w.private}</p>
      <Range name={w.cropWidth} min={20} max={100} value={s.crop} show={s.crop + '%'}
        set={crop => alter({ crop, shown:true }, 'crop', crop / 100)} />
      <div className="ds-measure">
        <span>{grid.h} × {grid.w} {line('格', 'cells')}</span><span>→</span>
        <b>{slots} + {input.tokens.length} = {slots + input.tokens.length}</b>
        <small>{line('个位置', 'slots')}</small>
      </div>
    </> : <>
      <div className="ds-formula"><b>{grid.h} × ({grid.w} + 1) + 2</b> = {grid.count}</div>
      {!s.shown && <Action outline icon={ArrowBendDownRight} onClick={ui.show}>{w.toText}</Action>}
      {s.shown && <>
        <Tabs label={w.mergeMethod} tabs={slotsText.map((label, i) => ({id: String(i), label}))}
          value={String(s.marker)} onChange={v => set({ marker:Number(v) as Setup['marker'] })} />
        <div className="ds-measure"><b>#{imageSlot}</b><span>· ID 129264</span><span>· type {s.marker}</span></div>
      </>}
      <Range name={w.imageCell} min={1} max={grid.h * grid.w} value={cell.index + 1}
        show={(cell.row + 1) + ' × ' + (cell.col + 1)} set={v => set({ patch:v - 1, marker:1 }, 'patch', v / (grid.w * grid.h))} />
      {s.shown && s.marker === 1 && ui.lab.imageEffect
        ? <button type="button" className="ds-effect" onClick={ui.open}>
            <Evidence type="mini">{line('末词看向图像', 'Last token → image')} {pct(ui.lab.imageWeight)}</Evidence>
            <span>ΔH {ui.lab.imageEffect.delta.toFixed(3)}</span><CaretRight />
          </button>
        : <p className="ds-subtle">{s.shown
          ? line('此处用学到的边界向量填入。', 'A learned delimiter vector goes here.')
          : line('格点按行读入。这里用亮度示意视觉特征。', 'Cells enter row by row. Brightness stands in for visual features.')}</p>}
    </>}
  </>
}

function ReadingLoad({ ui }: WithUI) {
  const { lab: { s, length, ced, slots }, w, set, alter, copy: { line } } = ui
  return <>
    <div className="ds-runline">
      <Tabs label={w.length} value={s.long ? 'long' : 'short'} onChange={mode => set({ long:mode === 'long', split:0, shown:mode === 'long' })}
        tabs={[{id:'short',label:w.short},{id:'long',label:w.long}]} />
      {!!slots && <button type="button" className="ds-inline" onClick={() => alter({ image:false, long:false, shown:false })}>{w.onlyText}</button>}
    </div>
    <div className="ds-split">
      <span>{w.prompt} <b>{pretty(ced.prompt)}</b></span>
      <span>{w.continue} <b>{pretty(ced.decode)}</b></span>
    </div>
    <Slider label={w.cedLabel} value={ced.prompt} min={ui.lab.minPrompt} max={length - 1} step={1} readout={pretty(ced.prompt)}
      onChange={v => set({ split:v, shown:true }, 'split', v / length)} />
    <div className="ds-measure"><span>{w.replay} <b>{ced.replay}</b></span>
      <span>{w.skipped} <b>{pretty(ced.skipped)}</b></span>
    </div>
    <button type="button" className="ds-inline" aria-pressed={s.cached} onClick={() => set({cached:!s.cached, shown:true})}>
      {line('复用前 75% 的全局缓存', 'Reuse 75% of the global prefix')} · {s.cached ? w.on : w.off}
    </button>
  </>
}

function Sparse({ ui }: WithUI) {
  const { lab: { s, sparse, layer }, w, set, copy: { line } } = ui
  const levels = [{id:'Local',label:w.localOnly}, {id:'Full',label:'Full'}, {id:'Reindex',label:'Reindex'}, {id:'Reuse',label:'Reuse'}]
  return <>
    <div className="ds-runline ds-needle">
      <button type="button" title={w.needle} onClick={() => set({cursor:ANCHOR, shown:true})}>
        <span>{ANCHOR + 1}</span> {line('「果篮在蓝门旁」', '“A canoe by the blue door”')}
      </button>
      <b data-hit={sparse.found}>{sparse.found ? w.hit : w.miss}</b>
    </div>
    <Range name={w.cursor} value={s.cursor + 1} min={1} max={MAX_POSITION + 1} set={v => set({cursor:v - 1, shown:true}, 'cursor', v / MAX_POSITION)} />
    <Tabs label="CSA2" value={layer.kind} tabs={levels} onChange={v => set({layer:[0,20,24,25][levels.findIndex(x => x.id === v)], shown:true})} />
    <Range name={w.byLayer} min={1} max={40} value={s.layer + 1} show={(s.layer + 1) + ' / 40'} set={v => set({layer:v - 1, shown:true}, 'layer', v / 40)} />
    <div className="ds-measure">
      <span>{w.local} <b>{sparse.end - sparse.start}</b></span>
      <span>KV <b>{layer.kv === null ? '–' : 'L' + layer.kv}</b></span>
      <span>IDX <b>{layer.index === null ? '–' : 'L' + layer.index}</b></span>
    </div>
  </>
}

function Routing({ ui }: WithUI) {
  const { lab: { s, gate, expert, rank }, w, set, onPick, copy:{line} } = ui
  const raw = gate.scores[expert], bonus = gate.bias[expert]
  return <>
    <div className="ds-experts" role="group" aria-label={w.experts}>
      {gate.selected.map((id,i) => <button type="button" key={id} aria-pressed={id === expert}
        onClick={() => onPick('expert', id)}><b>#{id}</b><small>{gate.weights[i].toFixed(3)}</small></button>)}
    </div>
    <Range name={w.bias} min={-2} max={2} step={.05} value={s.bias} show={'× ' + s.bias.toFixed(2)}
      set={bias => set({ bias, shown:true }, 'bias', (bias + 2) / 4)} />
    <div className="ds-measure"><b>#{expert}</b><span>{w.rank} {(raw + bonus).toFixed(3)}</span>
      <span>{w.weight} <b>{rank < 0 ? '0' : gate.weights[rank].toFixed(3)}</b></span>
    </div>
    <p className="ds-subtle">{line('挑选看原分加偏置，混合只用入选者的原分。', 'Bias affects selection. Only the original scores set the weights.')}</p>
  </>
}

function Lookup({ ui }: WithUI) {
  const { lab:{ s, step, input }, w, set, copy:{line} } = ui
  const address = lookupRows(step.ngram, s.layer === 1 ? 1 : 14)
  return <>
    <div className="ds-runline">
      <ContextTabs ui={ui} />
      <Tabs label="Engram" value={String(s.layer)} tabs={[{id:'1',label:'L1'}, {id:'14',label:'L14'}]}
        onChange={v => set({layer:Number(v)})} />
    </div>
    <div className="ds-pairs">{input.tokens.slice(Math.max(0, input.selected - 3), input.selected + 1).map((t,i) =>
      <span key={i}>{visible(t.text)}<small>{t.id}</small></span>)}</div>
    <div className="ds-runline">
      <Evidence type="verified">{w.verified}</Evidence>
      <b>{line('2 元 · 头 0', 'Bigram · head 0')} → {address.length ? pretty(address[0]) : '—'}</b>
    </div>
    <p className="ds-subtle">{line('上面是公开规则算出的行号。图中用三张小表演算门值。', 'This row follows the public rule. The diagram uses three tiny tables for gating.')}</p>
  </>
}

function Sampling({ ui }: WithUI) {
  const { lab: { s, choices, choice, input, run, next }, set, w, copy: { line } } = ui
  const joined = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (joined.current) joined.current.scrollTop = joined.current.scrollHeight
  }, [s.at, s.tail.length, s.shown])
  if (s.at === 'again') return <>
    <p className="ds-joined" ref={joined}>{input.tokens.map((t,i) => <span key={i} data-fresh={i > input.end || undefined}>{t.text}</span>)}
      {!s.shown && <mark>{next.text}</mark>}</p>
    {s.tail.length >= MAX_TAIL && <small>{line('滚动保留最近 64 个续写片段，移出部分会触发重算。', 'Only the last 64 additions are kept. Rolling forward can require a new pass.')}</small>}
    {!s.shown ? <Action outline icon={ArrowBendDownRight} onClick={ui.commit}>{w.submit}</Action> : <>
      <div className="ds-measure"><span>{line('复用', 'Reused')} <b>{run.reused}</b></span>
        <span>{line('新算', 'Computed')} <b>{run.steps.length - run.reused}</b></span></div>
      <Action outline icon={ArrowUUpLeft} onClick={() => ui.go('sample')}>{w.redo}</Action>
    </>}
  </>
  return <>
    <div className="ds-choice-grid" role="group" aria-label={w.next}>
      {choices.map(c => <button type="button" key={c.id} data-candidate={c.id}
        aria-pressed={choice?.id === c.id} onClick={() => ui.onPick('candidate', c.id)}
        style={{'--mass': c.p * 100 + '%'} as CSSProperties}>
        <b>{visible(c.text)}</b><span>{pct(c.p)}</span>
      </button>)}
    </div>
    <Range name={w.temp} min={0} max={2} value={s.temp} show={s.temp.toFixed(2)} step={.05}
      set={temp => set({temp, choice:-1, manual:false, shown:false}, 'temperature', temp / 2)} />
    <div className="ds-runline">
      <label className="ds-seed">{w.seed}
        <input type="number" inputMode="numeric" min={0} max={4294967295} value={s.seed}
          onFocus={e => e.target.select()} onChange={e => set({ seed:Math.min(4294967295, Math.max(0, Math.floor(e.currentTarget.valueAsNumber || 0))),
            choice:-1, manual:false, shown:false }, 'seed')} />
      </label>
      <button type="button" className="ds-inline" onClick={ui.draw}><Shuffle />{w.draw}</button>
    </div>
  </>
}

export function Bench({ ui }: WithUI) {
  const { lab: { s } } = ui
  const content = { tokens:Reading, context:Reading, crop:ImageInput, merge:ImageInput,
    machine:Exploration, board:Exploration, flow:Exploration, neurons:Exploration,
    ced:ReadingLoad, sparse:Sparse, moe:Routing, engram:Lookup, sample:Sampling, again:Sampling }
  const Content = content[s.at]
  return <section className="ds-bench" data-experience-overlay="true" aria-label={ui.w[s.at]}>
    <Content key={s.at} ui={ui} />
    <button type="button" className="ds-more" onClick={ui.open}><DotsThree />{ui.lab.depth?ui.copy.line('看矩阵、公式和干预图','Matrices, formulas and effects'):ui.w.info}</button>
  </section>
}
