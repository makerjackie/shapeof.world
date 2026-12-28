/** For tests only. The application never imports this file. No checkpoint activations. */
import type { Lang, SceneProps, Stage } from '../contract'
import { examples, layers, planGrid } from '../evidence'
import { candidates, createMini, memoryBuckets, sparsePlan, workedGate } from '../mini'
import { makeVision, stillLife } from '../picture'

export function fixture(stage: Stage, lang: Lang = 'zh', scene: 0 | 1 = 0): SceneProps {
  const raw = examples[lang][scene]
  const tokens = raw.pieces.map((text, i) => ({ text, id: raw.ids[i] }))
  const mini = createMini().run({ lang, ids: raw.ids, key: 'test only' })
  const run = mini.steps.at(-1)!
  const position = 65535, layer = 25
  const image = stage === 'vision' && typeof Path2D !== 'undefined' ? makeVision(stillLife(), 100) : null
  return {
    stage, lang, layers, layer, tokens, selected: tokens.length - 1, attention: run.attention,
    hidden: run.hidden, embedding: run.embedding, gate: workedGate(run.hidden),
    candidates: candidates(lang, run.logits, 1), choice: null, imageStep: 0,
    grid: image?.grid ?? planGrid(840, 588), picture: image?.picture ?? null, features: image?.features,
    length: 1048576, position, target: 42, hits: sparsePlan(position, layers[layer]).hits,
    ngram: run.ngram, buckets: memoryBuckets(run.ngram), memoryGate: run.memoryGate,
    focus: false, reduced: true, reset: 0, onPick: () => {},
  }
}
