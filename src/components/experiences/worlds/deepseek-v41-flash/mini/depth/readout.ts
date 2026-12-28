import type { Lang } from '../../contract'
import { layers } from '../../evidence'
import { training } from '../head'
import type { Vector } from '../numeric'
import { vocabulary } from '../sampling'
import type { DepthCache } from './attention'
import { forward } from './forward'
import { parameters } from './parameters'
import { depthSpec as spec, type DepthMatrix } from './types'

const heads: Partial<Record<Lang, DepthMatrix>> = {}

/** A separate bias-free ridge head on the 40-layer states. Only the authored
 * ID fragments are shared with the 1+1 experiment, never its activations. */
function* fit(lang: Lang): Generator<void, DepthMatrix> {
  // Split the initial parameter materialization as well as the training rows.
  for (let i = 0; i < layers.length; i++) {
    parameters(layers[i])
    if (i % 4 === 3) yield
  }
  const seen = new Map<string, { cache: DepthCache; hidden: Vector }>()
  const d = spec.width
  const m = Array.from({ length: d }, (_, i) =>
    Array.from({ length: d + spec.outputs }, (_, j): number => i === j ? 0.9 : 0))
  for (const row of training[lang]) {
    const label = vocabulary[lang].findIndex(word => word.id === row[row.length - 1])
    if (label < 0 || row.length < 2) throw new RangeError('invalid depth training row')
    const history: DepthCache[] = []
    let key = ''
    let x: Vector = []
    // Identical prefixes are deterministic and shared during this fit only.
    for (let t = 0; t < row.length - 1; t++) {
      key += '/' + row[t]
      let entry = seen.get(key)
      if (!entry) {
        const { cache, hidden } = forward(history, row, t, false)
        entry = { cache, hidden }
        seen.set(key, entry)
        yield
      }
      x = entry.hidden
      history.push(entry.cache)
    }
    for (let i = 0; i < d; i++) {
      for (let j = 0; j < d; j++) m[i][j] += x[i] * x[j]
      m[i][d + label] += 4.5 * x[i]
    }
  }
  // Solve (XᵀX + 0.9 I) W = Xᵀ Y. The diagonal penalty makes it positive definite.
  for (let p = 0; p < d; p++) {
    const pivot = m[p][p]
    for (let j = p; j < m[p].length; j++) m[p][j] /= pivot
    for (let i = 0; i < d; i++) {
      if (i === p) continue
      const f = m[i][p]
      for (let j = p; j < m[i].length; j++) m[i][j] -= f * m[p][j]
    }
  }
  return Object.freeze(vocabulary[lang].map((_, j) => Object.freeze(m.map(row => row[d + j]))))
}

interface FitTask {
  lang: Lang
  users: number
  generator?: Generator<void, DepthMatrix>
  cancel?: () => void
}
const tasks: Partial<Record<Lang, FitTask>> = {}

function start(lang: Lang): FitTask {
  return tasks[lang] ??= { lang, users: 0, generator: fit(lang) }
}

function release(task: FitTask) {
  if (tasks[task.lang] !== task) return
  task.cancel?.()
  task.cancel = undefined
  task.generator = undefined // releases the transient training trie
  delete tasks[task.lang]
}

function advance(task: FitTask) {
  if (!task.generator) return
  try {
    const next = task.generator.next()
    if (next.done) {
      heads[task.lang] = next.value
      release(task)
    }
  } catch (error) {
    release(task)
    throw error
  }
}

function schedule(task: FitTask) {
  const tick = (idle?: IdleDeadline) => {
    if (tasks[task.lang] !== task) return // stale callback after cancellation
    task.cancel = undefined
    const start = performance.now()
    if (!idle || idle.didTimeout || idle.timeRemaining() >= 4) {
      // Yield between individual causal positions. Never start another one
      // after exhausting the small per-callback budget.
      do {
        advance(task)
      } while (task.generator && idle && idle.timeRemaining() >= 5 && performance.now() - start < 4)
    }
    if (task.generator) schedule(task)
  }
  if (typeof window.requestIdleCallback === 'function' && typeof window.cancelIdleCallback === 'function') {
    const id = window.requestIdleCallback(tick, { timeout: 160 })
    task.cancel = () => window.cancelIdleCallback(id)
  } else {
    const id = window.setTimeout(tick, 0)
    task.cancel = () => window.clearTimeout(id)
  }
}

/** Explicit, optional browser warm-up. No import-time scheduling. Multiple
 * views share one task per language. The last cleanup releases pending work. */
export function warmDepth(lang: Lang): () => void {
  if (lang !== 'zh' && lang !== 'en') throw new RangeError('depth language')
  if (heads[lang] || typeof window === 'undefined') return () => {}
  const task = start(lang)
  task.users++
  if (!task.cancel) schedule(task)
  let closed = false
  return () => {
    if (closed) return
    closed = true
    if (--task.users === 0) release(task)
  }
}

/** Output-major, six rows × twelve columns. No constant or bias term.
 * A direct read finishes any in-progress work instead of restarting it. */
export function depthReadout(lang: Lang): DepthMatrix {
  if (lang !== 'zh' && lang !== 'en') throw new RangeError('depth language')
  if (!heads[lang]) {
    const task = start(lang)
    task.cancel?.()
    task.cancel = undefined
    while (task.generator) advance(task)
  }
  return heads[lang]!
}
