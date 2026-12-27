import type { Lang, MiniInput, MiniRun, Stage, TraceRecord } from '../contract'
import { append, type FeatureStep, type State } from './features'
import { logitsFor } from './head'
import type { Vector } from './numeric'
import { backbone, IMAGE_END, IMAGE_ROW, IMAGE_START, miniSpec } from './spec'

interface Run extends MiniRun {
  steps: readonly FeatureStep[]
}

/** A trace is a view over the forward result. Reused vectors are referenced,
 * not copied. Private swatch values and filenames do not enter this record. */
function traceOf(states: State[], imageCount: number, key: string, reused: number) {
  const records: TraceRecord[] = []
  let position = 0
  function record(stage: Stage, layer: number | null, operation: string, values: Vector, unit = 'value') {
    records.push({ order: records.length, input: key, position, layer, stage, operation, values, unit,
      source: 'mini', scope: '12-wide classroom model, 1 encoder + 1 decoder, 8 choose 2 + 1' })
  }
  if (states.length) record('ced', null, 'prefix', [reused, states.length - reused], '(reused, new)')
  if (imageCount) record('vision', null, 'imageSlots', [imageCount], 'slots')
  for (position = imageCount; position < states.length; position++) {
    const { raw, step, global } = states[position]
    record('tokens', null, 'input', [raw], 'id')
    record('tokens', null, 'embedding', step.embedding)
    record('engram', 0, 'ngram', step.ngram, 'id')
    record('engram', 0, 'buckets', step.buckets, 'row')
    record('engram', 0, 'memoryGate', [step.memoryGate], 'gate')
    record('ced', 0, 'encoder', step.encoder)
    record('ced', 1, 'globalKey', global.k)
    record('ced', 1, 'globalValue', global.v)
    record('sparse', 1, 'globalPositions', step.globalPositions, 'position')
    record('context', 1, 'attention', step.attention, 'weight')
    record('moe', 1, 'scores', step.gate.scores)
    record('moe', 1, 'bias', step.gate.bias)
    record('moe', 1, 'selected', step.gate.selected, 'expert')
    record('moe', 1, 'weights', step.gate.weights, 'weight')
    record('context', 1, 'hidden', step.hidden)
    record('sample', null, 'logits', step.logits, 'logit')
  }
  return records
}

/** The reusable prefix must match by value AND modality. Public sample keys are
 * trace labels only. A changed suffix cannot invalidate earlier causal states.
 * The cache lives solely in this instance and never writes to local storage. */
export function createMini() {
  const states: State[] = []
  const scratch = new Float64Array(miniSpec.window)
  let language: Lang | null = null
  function clear() {
    states.length = 0
    scratch.fill(0)
    language = null
  }
  function run({ lang, ids, image = [], key }: MiniInput): Run {
    if (image.some(x => !(Math.abs(x) <= 1 || x === IMAGE_START || x === IMAGE_ROW || x === IMAGE_END))) {
      throw new RangeError('image slots')
    }
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id >= backbone.vocabulary)) throw new RangeError('token id')
    if (language !== lang) clear()
    language = lang
    const length = image.length + ids.length
    const at = (i: number) => i < image.length ? image[i] : ids[i - image.length]
    let reused = 0
    while (reused < length && reused < states.length &&
      states[reused].image === (reused < image.length) && states[reused].raw === at(reused)) reused++
    states.length = reused
    const head = (hidden: Vector) => logitsFor(lang, hidden)
    for (let pos = reused; pos < length; pos++) append(states, at(pos), image.length, head, scratch)
    scratch.fill(0)
    return {
      reused, steps: states.map(x => x.step), trace: traceOf(states, image.length, key, reused),
    }
  }
  return { run, clear }
}
