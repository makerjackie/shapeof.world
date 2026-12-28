import { expect, it } from 'vitest'
import { examples } from '../../evidence'
import type { DepthCache } from './attention'
import { forward, replay } from './forward'
import { createDepth, depthFull, depthSpec, type DepthMute, type DepthRun } from './index'

/** Compare all exposed fields. Object.is also catches signed-zero changes.
 * No tolerance, rounding, stringified floats or selected-only summaries. */
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i]) && !equal(a[i], b[i])) return false
    return true
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(b)) return false
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  const keys = Object.keys(x)
  if (keys.length !== Object.keys(y).length) return false
  for (const key of keys) {
    if (!Object.hasOwn(y, key) || !equal(x[key], y[key])) return false
  }
  return true
}

function plan(base: DepthRun): DepthMute[] {
  return base.layers.flatMap(l => [...l.gate.selected, depthSpec.sharedId].map(expert => ({ layer: l.id, expert })))
}

it('does not lose a pending pair or a cached suffix when resuming at each of the forty layer boundaries', () => {
  const ids = [...examples.zh[0].ids, 5275, 320, 19416, 19416]
  const input = { lang: 'zh' as const, ids }
  const engine = createDepth()
  const fullPrefix = engine.run(input)
  const before = engine.run({ ...input, position: 4 })
  for (let layer = 0; layer < 40; layer++) {
    const target = before.layers[layer]
    const mute = { layer, expert: target.gate.selected[layer % 6] }
    const query = { ...input, position: 4, mute }
    const resumed = engine.run(query)
    if (layer > 0) expect(resumed.layers[layer - 1]).toBe(before.layers[layer - 1])
    expect(resumed.layers[layer].attention).toBe(target.attention)
    expect(equal(resumed, depthFull(query))).toBe(true)
  }
  expect(equal(engine.run(input), fullPrefix)).toBe(true)
  expect(() => depthFull({ ...input, mute: { layer: 40, expert: 384 } })).toThrow(RangeError)
})

it('preserves the complete L20 bank for downstream reindexing at a long text position', () => {
  const ids = [...examples.en[0].ids, ...Array.from({ length: 64 }, (_, i) => i % 2 ? 16 : 36234)]
  const q = { lang: 'en' as const, ids, mute: { layer: 21, expert: 384 }, seed: 2, temperature: 0.7 }
  const a = createDepth().run(q)
  const b = depthFull(q)
  expect(equal(a, b)).toBe(true)
  expect(a.layers[36].attention.selection!.keys).toHaveLength(72)
  expect(a.layers[36].attention.globalCount).toBe(3)
})

// The full audit is opt-in: 1,120 independent from-empty reference passes,
// plus the identical request on an already populated intervention cache.
if (process.env.DS_DEPTH_REPLAY === '1') {
  for (const lang of ['zh', 'en'] as const) {
    for (const scene of [0, 1] as const) {
      it('matches all 280 from-empty deletions and all warm repeats for ' + lang + scene, () => {
        const ids = examples[lang][scene].ids
        const input = { lang, ids, seed: 19, temperature: 1 }
        const model = createDepth()
        const baseline = model.run(input)
        expect(equal(baseline, depthFull(input))).toBe(true)
        const masks = plan(baseline)
        expect(masks).toHaveLength(280)
        let verified = 0, repeated = 0
        const start = performance.now()
        for (const mute of masks) {
          const query = { ...input, mute }
          const expected = depthFull(query)
          const actual = model.run(query)
          if (!equal(expected, actual)) throw Error('cold mismatch at ' + JSON.stringify(mute))
          verified++
          const again = model.run(query)
          if (again.layers !== actual.layers || !equal(again, expected)) {
            throw Error('repeat mismatch at ' + JSON.stringify(mute))
          }
          repeated++
          if (model.run(input).layers !== baseline.layers) throw Error('contaminated baseline')
        }
        const auditMs = performance.now() - start
        // Time just the per-position core, with the same pre-existing history
        // on both paths. The public six-word readout and rendering are excluded.
        const history: DepthCache[] = []
        const pos = ids.length - 1
        for (let i = 0; i < pos; i++) history.push(forward(history, ids, i, false).cache)
        const base = forward(history, ids, pos, true)
        const bench = (fast: boolean) => {
          let witness = 0
          const t = performance.now()
          for (const mute of masks) {
            const result = fast ? replay(history, ids, base, mute) : forward(history, ids, pos, true, mute)
            witness += result.hidden[0]
          }
          return { ms: +(performance.now() - t).toFixed(3), witness }
        }
        const whole = bench(false)
        const resumed = bench(true)
        expect(whole.witness).toBe(resumed.witness)
        console.log(JSON.stringify({ lang, scene, verified, repeated, auditMs, whole, resumed }))
        model.clear()
      }, 120_000)
    }
  }
}
