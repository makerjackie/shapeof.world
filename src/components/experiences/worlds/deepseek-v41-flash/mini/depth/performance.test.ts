import { expect, it } from 'vitest'
import { examples } from '../../evidence/manifest'
import { createDepth, depthExpert, depthReadout } from './index'

it('runs the 40-layer text lesson using a dedicated 6 × 12 head', () => {
  const r = createDepth().run({ lang: 'zh', ids: examples.zh[0].ids })
  expect(r.layers).toHaveLength(40)
  expect(r.layers.every(l => l.gate.scores.length === 384 && l.gate.selected.length === 6)).toBe(true)
  expect(r.readout).toBe(depthReadout('zh'))
  expect(r.terms).toHaveLength(6)
  expect(r.terms.every(row => row.length === 12 && row.every(Number.isFinite))).toBe(true)
})

if (process.env.DS_DEPTH_BENCH === '1') {
  it('reports initial fitting, short forwards, repeated intervention and long prefix timings', () => {
    const now = () => performance.now()
    const elapsed = (t: number) => +(now() - t).toFixed(3)
    const measure = (label: string, action: (i: number) => number) => {
      const ms: number[] = []
      let sum = 0
      for (let i = 0; i < 25; i++) {
        const t = now()
        sum += action(i)
        if (i >= 5) ms.push(elapsed(t))
      }
      ms.sort((a, b) => a - b)
      console.log(JSON.stringify({ label, n: ms.length, p50: ms[9], p95: ms[18], max: ms[19], sum }))
    }
    for (const lang of ['en', 'zh'] as const) {
      let t = now()
      depthReadout(lang)
      console.log(JSON.stringify({ lang, fitMs: elapsed(t) }))
      const model = createDepth()
      for (const scene of [0, 1] as const) {
        const input = { lang, ids: examples[lang][scene].ids }
        t = now()
        const r = model.run(input)
        const forwardMs = elapsed(t)
        const witness = [0, 1, 2, 14, 19, 20, 24, 39].map(i => {
          const l = r.layers[i]
          return [i, +l.output[0].toFixed(9), l.gate.selected, l.attention.selection?.selected]
        })
        const changed = [0, 14, 20, 39].flatMap(layer => [r.layers[layer].gate.selected[0], 384].map(expert => {
          const a = model.run({ ...input, mute: { layer, expert } })
          const delta = Math.max(...r.logits.map((z, j) => Math.abs(z - a.logits[j])))
          const routes = a.layers.filter((l, i) => l.gate.selected.join() !== r.layers[i].gate.selected.join()).length
          return [layer, expert, delta, routes, a.choices[0].id, a.choices[0].p]
        }))
        const clipped = r.layers.reduce((n, l) => n + [...l.gate.selected, 384].reduce((v, e) => {
          const d = depthExpert(l, e)
          return v + d.gate.filter(x => x > 10).length + d.up.filter(x => Math.abs(x) > 10).length
        }, 0), 0)
        console.log(JSON.stringify({ lang, scene, forwardMs, logits: r.logits, top: r.choices[0],
          second: r.choices[1], witness, changed, clipped }))
      }
      model.clear()
    }
    const model = createDepth()
    const input = { lang: 'en' as const, ids: examples.en[0].ids }
    measure('8-token-cold', () => {
      model.clear()
      return model.run(input).logits[0]
    })
    measure('8-token-sampling', seed => model.run({ ...input, seed }).choices[0].p)
    measure('8-token-targeted-mute', layer => model.run({ ...input, mute: { layer, expert: 384 } }).logits[0])
    const ids = [...input.ids, ...Array(64).fill(16)]
    const t = now()
    const r = createDepth().run({ ...input, ids })
    console.log(JSON.stringify({ label: '72-token-cold', ms: elapsed(t), top: r.choices[0] }))
    expect(r.layers[39].attention.localCount).toBe(ids.length)
    model.clear()
  })
}
