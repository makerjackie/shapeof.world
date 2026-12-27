import { useEffect, useMemo, useState } from 'react'
import type { Lang, MiniInput, SceneProps, TraceRecord } from './contract'
import { examples, imageTokenId, layers, lookupRows } from './evidence'
import { candidates, cedPlan, createMini, draw, sampleTrace, sparsePlan, workedGate } from './mini'
import { ANCHOR, MAX_POSITION, difference, stageOf, sum, textInput, type Setup } from './model'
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
  const vision = useMemo(() => s.image ? makeVision(local ?? sample.read(), s.crop) : null,
    [s.image, s.crop, local, sample])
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
  const boundary = Math.max(1, Math.min(s.split || length - 1, length - 1))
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
      other, altIds,
      before: difference(anchor.embedding, other.embedding),
      after: difference(anchor.hidden, other.hidden),
      suffix: difference(anchor.hidden, baseline.hidden),
      now: candidates(lang, anchor.logits, s.temp),
      then: candidates(lang, other.logits, s.temp),
    }
  }, [stage, lang, cut, end, anchor, slots, s.future, s.scene, s.temp, raw, key, otherTrack, vision])
  useEffect(() => () => { track.clear(); otherTrack.clear() }, [track, otherTrack])

  const scene: Omit<SceneProps, 'onPick' | 'reset' | 'reduced'> = {
    stage, lang, layers, layer: s.layer, tokens, selected, attention, hidden: step.hidden,
    embedding: step.embedding, gate, candidates: choices, choice: choice?.id ?? null,
    grid: vision?.grid ?? null, picture: vision?.picture ?? null,
    imageStep: s.at === 'crop' ? 0 : s.at === 'merge' && !s.shown ? 1 : 2,
    length: stage === 'sparse' ? MAX_POSITION + 1 : stage === 'ced' ? length : run.steps.length,
    position: stage === 'sparse' ? s.cursor : stage === 'ced' ? boundary - 1 : position,
    hits: sparse.hits, target: ANCHOR, ngram: step.ngram, focus: s.focus, memoryGate: step.memoryGate,
    buckets: step.buckets, expert, patch: cell?.index, replay: ced.replay, cached: ced.reusedGlobal, encoderReplay: ced.encoderReplay, imageWeight, imageSlot, features: vision?.features,
  }
  return {
    lang, s, key, input, stage, step, anchor, final, run, position, attention, imageWeight,
    choices, choice, next, drawn, gate, expert, rank, length, ced, layer, sparse, compare, scene,
    vision, cell, imageSlot, slots, imageEffect, local: !!local && s.image,
  }
}

export type Lab = ReturnType<typeof useLab>

/** A compact, reproducible trace for the selected position. Public structure is kept
 * separate from both the tiny forward pass and the worked 384-way gate. */
export function records(lab: Lab): TraceRecord[] {
  const { s, key, position, input, layer, stage, vision, cell, run, choices, gate, ced, sparse } = lab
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
