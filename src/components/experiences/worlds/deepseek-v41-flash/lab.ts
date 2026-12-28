import { useEffect, useMemo, useState } from 'react'
import type { Lang, MiniInput, SceneProps, TraceRecord } from './contract'
import { examples, imageTokenId, layers, lookupRows } from './evidence'
import { candidates, cedPlan, createMini, draw, sampleTrace, sparsePlan, workedGate } from './mini'
import { ANCHOR, MAX_POSITION, difference, stageOf, sum, textInput, type Setup } from './model'
import { isBlock, machineIndex, machineModules, machineWeight, stations } from './pathway'
import { networkFrame } from './mini/network'
import { muteExpert } from './mini/intervention'
import { panorama } from './mini/panorama'
import { selectSignal } from './signal/path'
import { probe } from './wire'
import { depthRecords, useDepth } from './depth'
import { makeVision, sampleCache, slotOf, type Picture } from './picture'

/** Do not count drawing another frame or moving the camera as a new model run. */
export function createTrack() {
  const engine = createMini()
  let last: { signature: string; image: MiniInput['image']; run: ReturnType<typeof engine.run> } | undefined
  return {
    read(input: MiniInput) {
      const signature = [input.lang, input.key, ...input.ids].join('/')
      if (last && signature === last.signature && input.image === last.image) return last.run
      const run = engine.run(input)
      last = { signature, image: input.image, run }
      return run
    },
    clear() { last = undefined; engine.clear() },
  }
}

export function useLab(s: Setup, lang: Lang, local: Picture | null) {
  const [track] = useState(createTrack)
  const [otherTrack] = useState(createTrack)
  const [sample] = useState(() => sampleCache())
  const expectImage = s.at === 'context' || (s.at === 'tokens' && s.shown)
  useEffect(() => {
    if (local || (!s.image && !expectImage)) {
      sample.clear()
      return
    }
    if (s.image || typeof window.requestIdleCallback !== 'function') return
    // Optional warm-up after engaging with a sentence. No work on first paint,
    // no idle job after navigating away, no dependence on this API for results.
    const pending = window.requestIdleCallback(() => {
      if (document.visibilityState === 'visible') sample.read()
    })
    return () => window.cancelIdleCallback(pending)
  }, [sample, local, expectImage, s.image])
  const depth = useDepth(s,lang)
  const signal=useMemo(()=>depth&&s.depth===4?selectSignal(depth,s):null,[depth,s])
  const vision = useMemo(() => s.image && !s.depth ? makeVision(local ?? sample.read(), s.crop) : null,
    [s.image, s.crop, local, sample, s.depth])
  const slots = vision?.grid.count ?? 0
  const cell = vision ? slotOf(vision.grid, s.patch) : null
  const imageSlot = vision && cell ? [0, cell.slot, (cell.row + 1) * (vision.grid.w + 1), slots - 1][s.marker] : undefined
  const stage = stageOf(s)
  const input = textInput(s, lang)
  const { raw, tokens, ids, selected, end, cut } = input
  const key = lang + '/' + s.scene + (cut ? '/cut-' + cut : '') + (slots ? '/vision' : '')
  const run = track.read({ lang, ids, key, image: vision?.features })
  const position = slots + selected
  const step = run.steps[position]
  const anchor = run.steps[slots + end]
  const final = run.steps[run.steps.length - 1]
  const attention = tokens.map((_, i) => step.attention[slots + i] ?? 0)
  const imageWeight = slots ? sum(step.attention.slice(0, slots)) : 0
  const choices = useMemo(() => candidates(lang, step.logits, s.temp), [lang, step.logits, s.temp])
  const imageEffect = useMemo(() => {
    if (!slots || (s.at !== 'merge' && s.at !== 'context')) return null
    // Same text IDs. Removing the entire image prefix also shifts the text positions.
    const reference = createMini().run({ lang, ids: textInput(s, lang).ids, key: key + '/text-only' }).steps[selected]
    const without = candidates(lang, reference.logits, s.temp).find(c => c.id === choices[0].id)!
    return {
      delta: difference(step.hidden, reference.hidden), entry: difference(step.embedding, reference.embedding),
      without, withImage: choices[0],
    }
  }, [s, slots, lang, key, selected, choices, step])
  const choice = choices.find(x => x.id === s.choice)
  const drawn = draw(choices, s.seed)
  const next = choice ?? drawn
  const gate = useMemo(() => workedGate(step.hidden, s.bias), [step.hidden, s.bias])
  const expert = s.expert < 0 ? gate.selected[0] : s.expert
  const rank = gate.selected.indexOf(expert)
  const length = s.long ? 4096 : tokens.length + slots + 1
  // The first prefill must cover the entire image span. Replay is a separate
  // concern. The long ruler is an independent 4,096-position example.
  const minPrompt = s.long ? 1 : Math.max(1,slots)
  const boundary = Math.max(minPrompt, Math.min(s.split || length - 1, length - 1))
  const ced = cedPlan(length, boundary - 1, s.cached ? Math.floor(boundary * .75) : 0)
  const layer = layers[s.layer]
  const sparse = useMemo(() => sparsePlan(s.cursor, layer, ANCHOR), [s.cursor, layer])
  const compare = useMemo(() => {
    if (stage !== 'context') { otherTrack.clear(); return null }
    const alt = examples[lang][1 - s.scene]
    const altIds = cut ? alt.ids.slice(-end - 1) : alt.ids
    const altRun = otherTrack.read({ lang, key: lang + '/' + (1 - s.scene), ids: altIds, image: vision?.features })
    const other = altRun.steps[altRun.steps.length - 1]
    // A fresh uncached pass is the counterfactual for the punctuation experiment.
    const baseline = s.future
      ? createMini().run({ lang, ids: raw.ids.slice(cut), image: vision?.features, key }).steps[slots + end]
      : anchor
    return {
      other, altIds, baseline,
      before: difference(anchor.embedding, other.embedding),
      after: difference(anchor.hidden, other.hidden),
      suffix: difference(anchor.hidden, baseline.hidden),
      now: candidates(lang, anchor.logits, s.temp),
      then: candidates(lang, other.logits, s.temp),
    }
  }, [stage, lang, cut, end, anchor, slots, s.future, s.scene, s.temp, raw, key, otherTrack, vision])
  useEffect(() => () => { track.clear(); otherTrack.clear() }, [track, otherTrack])

  // A selected wire is a lens on the cached computation. Model coefficients and
  // the original logits stay fixed while a visitor drags the what-if slider.
  const unit = machineIndex(s)
  const parts = stations(unit)
  const partIndex = Math.min(s.part, parts.length-1)
  const part = parts[partIndex]
  const op = stage === 'neurons' ? s.op : 'head'
  const opening = s.at==='tokens' && !s.shown && s.pick<0
  const frames = useMemo(() => {
    const request = {
      run, lang, position, imageCount:slots, op, temperature:s.temp, seed:s.seed, manual:s.manual?s.choice:undefined,
      expert:s.tiny<0?undefined:s.tiny, channel:s.channel, keyPosition:s.keyRow<0?undefined:Math.min(position,s.keyRow),
      branch:s.globalKey?'global' as const:'local' as const,
    }
    if (stage === 'flow') return { flow:panorama(request) }
    // The landing view is the very same last part of the small forward pass.
    // The 40-layer schematic is made visible separately on token selection.
    if (opening) return {
      base:networkFrame(request), flow:panorama(request),
      entrance:{router:networkFrame({...request,op:'router'}),mix:networkFrame({...request,op:'mix'})},
    }
    if (stage==='neurons' && (op==='expert'||op==='mix'||op==='head') && s.ablate>=-1 &&
        (s.tiny===8 || step.gate.selected.includes(s.tiny))) {
      const intervention = muteExpert(request,s.tiny,s.ablate)
      return { base:intervention.after[op], intervention }
    }
    if (stage === 'neurons' || stage === 'tokens') return { base:networkFrame(request) }
    return {}
  }, [run,lang,position,slots,op,step,s.ablate,s.temp,s.seed,s.manual,s.choice,s.tiny,s.channel,s.keyRow,s.globalKey,stage,opening])
  const { base, flow, intervention } = frames
  const point = flow?.points[s.point] ?? flow?.points[0]
  const wire = useMemo(() => base && stage==='neurons'
    ? probe(base,lang,s.node,s.edge,s.gain,s.temp,s.seed) : undefined, [base,lang,s.node,s.edge,s.gain,s.temp,s.seed,stage])
  const explore = stage==='machine' || stage==='board' || stage==='flow' || base ? {
    modules: stage==='board' ? parts : stage==='machine' ? machineModules(!!slots) : [],
    module: stage==='board' ? partIndex : stage==='flow' || opening ? s.point : unit,
    entrance:frames.entrance, depth:depth?.graph,
    flow, net:wire?.net ?? base, signal:signal?.net,
    node:signal?.focus.node ?? wire?.focus.node ?? -1, edge:signal?.focus.edge ?? wire?.focus.edge ?? -1,
  } : undefined

  const scene: Omit<SceneProps, 'onPick' | 'reset' | 'reduced'> = {
    stage, lang, layers, layer: s.layer, explore, tokens, selected, attention, hidden: step.hidden,
    reference: selected === end && compare ? (s.future ? compare.baseline : compare.other) : undefined,
    embedding: step.embedding, gate, candidates: choices, choice: choice?.id ?? null,
    grid: vision?.grid ?? null, picture: vision?.picture ?? null,
    imageStep: s.at === 'crop' ? 0 : s.at === 'merge' && !s.shown ? 1 : 2,
    length: stage === 'sparse' ? MAX_POSITION + 1 : stage === 'ced' ? length : run.steps.length,
    position: stage === 'sparse' ? s.cursor : stage === 'ced' ? boundary - 1 : position,
    hits: sparse.hits, target: ANCHOR, ngram: step.ngram, focus: s.focus, memoryGate: step.memoryGate,
    buckets: step.buckets, expert, patch: cell?.index, replay: ced.replay, cached: ced.reusedGlobal, encoderReplay: ced.encoderReplay, imageWeight, imageSlot, features: vision?.features,
    ...(depth && {
      hidden:depth.current.hidden,embedding:depth.current.embedding,gate:depth.layer.gate,
      candidates:depth.current.choices,choice:depth.winner.id,expert:depth.graph.expert,
      length:depth.current.ids.length,position:depth.current.position,
      attention:tokens.map((_,i)=>depth.layer.attention.rows
        .filter(r=>!r.global&&r.position===i).reduce((sum,r)=>sum+r.weight,0)),
      ngram:[],buckets:[],memoryGate:undefined,
    }),
  }
  return {
    lang, s, key, input, stage, step, anchor, final, run, position, attention, imageWeight,
    choices, choice, next, drawn, gate, expert, rank, length, minPrompt, ced, layer, sparse, compare, scene,
    unit, parts, part, partIndex, flow, point, wire, intervention, depth, signal,
    vision, cell, imageSlot, slots, imageEffect, local: !!local && s.image,
  }
}

export type Lab = ReturnType<typeof useLab>

/** A compact, reproducible trace for the selected position. Public structure is kept
 * separate from both the tiny forward pass and the worked 384-way gate. */
export function records(lab: Lab): TraceRecord[] {
  const { s, key, position, input, layer, stage, vision, cell, run, choices, gate, ced, sparse } = lab
  if(lab.depth)return depthRecords(lab.depth,s,key+'/depth40')
  const rows: TraceRecord[] = []
  const add = (source: TraceRecord['source'], operation: string, values: readonly number[], unit: string,
    scope: string, index: number | null = null, pos = position) => {
    rows.push({ order: rows.length, input: key, position: pos, stage, layer: index, source, operation, values, unit, scope })
  }
  if (vision && cell) {
    const g = vision.grid
    add('verified', 'plan_image_grid', [g.width, g.height, g.h, g.w, g.count], 'px, px, rows, columns, slots',
      'grid only, no vision weights', null, 0)
    const slot = lab.imageSlot ?? cell.slot
    const feature = vision.types[slot] === 1
    add('verified', 'merge_image_embeddings', [imageTokenId, vision.types[slot], ...(feature ? [cell.row, cell.col] : [])],
      feature ? 'id, type, row, col' : 'id, type', 'feature slot layout only', null, slot)
  }
  if (input.selected <= input.end) {
    const i = input.cut + input.selected
    add('verified', 'tokenizer', [input.raw.ids[i], ...input.raw.offsets[i]], 'id, start, end',
      'original plain-text span in code points')
  }
  for (const row of run.trace) {
    if (row.position === position || row.operation === 'prefix' || row.operation === 'imageSlots') {
      rows.push({ ...row, order: rows.length })
    }
  }
  if (lab.imageEffect) {
    const { entry, delta, without, withImage } = lab.imageEffect
    add('mini', 'imagePrefix', [entry, delta, lab.imageWeight, withImage.id, without.p, withImage.p],
      'ΔE, ΔH, attention, id, p(text), p(image + text)', 'image removal also shifts text positions')
  }
  if (stage === 'machine' || stage === 'board') {
    const ix = isBlock(lab.unit) ? layer.id : null
    add('architecture','logicalParameters',[lab.unit,machineWeight(lab.unit)],'module, scalars',
      'logical shapes, excludes quantizer metadata, tied tensors counted once',ix)
    if (stage==='board') add('architecture','stationParameters',[lab.partIndex,lab.part.parameters],
      'station, scalars','counts weight ownership, not active weights',ix)
  }
  if (stage==='flow' && lab.point) {
    add('mini','flowPoint',[s.point,...lab.point.value],'step, values','miniature forward path, zero-based point')
  }
  if (stage==='neurons' && lab.wire?.wire) {
    const a=lab.wire, e=a.wire
    add('mini','wire',[a.focus.edge,e.from,e.i,e.to,e.j,a.source!.values[e.i],e.term,a.target!.values[e.j]],
      'edge, c, i, c′, j, source, term, target',e.kind+' on '+a.net.op,a.net.layer)
    if (lab.intervention) {
      const {expert,coordinate,weight,before,after}=lab.intervention
      add('mini','mask',[expert,coordinate,weight,before.scale,after.scale],'id, coordinate, λ, 1/RMS, 1/RMS′','temporary mask after SiLU',1)
      add('mini','mutedState',after.hidden,'12 values','hidden state for temporary expert mask',1)
      add('mini','mutedReadout',after.choices.flatMap(x=>[x.id,x.logit,x.p]),'id, logit, p','only this temporary intervention')
    } else if (a.affected) {
      add('mini','readoutEdit',[a.base.edges[a.focus.edge].weight,s.gain,e.weight,a.affected.id,a.affected.p],
        'w, factor, w′, id, p','temporary readout intervention only')
      add('mini','editedDistribution',a.adjusted.flatMap(x=>[x.id,x.p]),'(id, p)','temporary readout intervention only')
    }
  }
  if (stage === 'ced') {
    add('illustration', 'boundedReplay', [ced.prompt, ced.replay, ced.skipped, ced.decode], 'tokens',
      'paper schedule, excluding partial projections', 20, ced.prompt - 1)
  }
  if (stage === 'sparse' || stage === 'ced' || stage === 'moe' || stage === 'engram') {
    add('architecture', layer.kind, [layer.kv ?? -1, layer.index ?? -1, Number(layer.engram)], 'KV, index, Engram',
      'source layer id, -1 means local only', layer.id, lab.scene.position)
  }
  if (stage === 'sparse') {
    add('illustration', 'sparsePositions', sparse.hits, 'positions', 'periodic toy scores, not model retrieval', layer.id, s.cursor)
  }
  if (stage === 'engram' && (s.layer === 1 || s.layer === 14)) {
    add('verified', 'lookupRows', lookupRows(lab.step.ngram, s.layer), 'row', 'address only, no table values', s.layer)
  }
  if (stage === 'moe') {
    add('mini', 'workedGate', gate.selected.flatMap((i, j) => [i, gate.scores[i], gate.bias[i], gate.weights[j]]),
      'id, score, bias, weight', 'independent 12 → 384 example, not the 8-way forward pass', layer.id)
  }
  if (stage === 'sample' || stage === 'context') {
    const sampling = sampleTrace(key, position, rows.length, choices, s.temp, s.seed, s.manual ? s.choice : undefined)
    rows.push(...(lab.choice ? sampling : sampling.slice(0, 2)))
  }
  return rows
}
