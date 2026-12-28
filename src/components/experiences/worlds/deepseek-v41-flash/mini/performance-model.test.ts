import { expect, it } from 'vitest'
import { examples } from '../evidence/manifest'
import { append, type State } from './features'
import { logitsFor } from './head'
import { createMini, IMAGE_END, IMAGE_ROW, IMAGE_START } from './index'

/** Deterministic luminance grid, with both delimiters and a row separator.
 * A 14 × 20 grid matches the 840 × 588 demonstration still life. A 14 × 72
 * strip exercises all 1,024 slots without measuring image decoding or drawing. */
function swatches(height: number, width: number, phase: number) {
  const image: number[] = [IMAGE_START]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) image.push(Math.sin(phase + x / 7 + y / 11))
    image.push(IMAGE_ROW)
  }
  image.push(IMAGE_END)
  return image
}

it('keeps the image prefix reusable while text or sampling changes', () => {
  const model = createMini()
  const sequence = { key: 'fruit', lang: 'zh' as const, image: swatches(14, 20, 1), ids: examples.zh[0].ids }
  const first = model.run(sequence)
  const same = model.run(sequence)
  expect(same.reused).toBe(302)
  const next = model.run({ ...sequence, ids: examples.zh[1].ids })
  expect(next.reused).toBe(296)
  expect(next.steps[295]).toBe(first.steps[295])
  model.clear()
})

it('matches eager prefill bit for bit, including deferred rows inspected after a cache edit', () => {
  const model = createMini()
  const image = swatches(14, 20, 1)
  const input = { key: 'fruit', lang: 'zh' as const, image, ids: examples.zh[0].ids }
  const lazy = model.run(input)
  model.run({ ...input, image: swatches(11, 31, 2) })
  model.clear()
  const dense: State[] = []
  const combined = image.concat(...input.ids)
  for (const id of combined) append(dense, id, image.length, x => logitsFor('zh', x))
  for (const i of [0, 1, 126, 127, 128, 294, 295, 296, 301]) {
    const s = lazy.steps[i], r = dense[i].step
    expect(s.attentionStart).toBe(r.attentionStart)
    expect(s.attention).toEqual(r.attention)
    expect(s.encoder).toEqual(r.encoder)
    expect(s.hidden).toEqual(r.hidden)
    expect(s.gate).toEqual(r.gate)
    expect(s.logits).toEqual(r.logits)
    expect(s.hidden).toBe(s.hidden)
  }
  expect(lazy.steps[295].logits[0]).toBeCloseTo(0.43391753892055, 12)
  expect(lazy.steps[301].logits[0]).toBeCloseTo(1.69872656547345, 12)
})

// Opt-in timings. The machine's present load is not a portable pass/fail threshold.
if (process.env.DS_MINI_BENCH === '1') {
  it('reports isolated CPU times for changing swatches, a hot prefix and the output step', () => {
    const measure = (label: string, width: number, hot: boolean) => {
      const model = createMini(), times: number[] = []
      let witness = 0
      for (let i = 0; i < 53; i++) {
        const image = swatches(14, width, hot ? 0 : i * 0.05)
        const input = { key: 'bench', lang: 'zh' as const, ids: examples.zh[i % 2].ids, image }
        const t = performance.now()
        const result = model.run(input)
        witness += result.steps.at(-1)!.logits[0]
        if (i >= 5) times.push(performance.now() - t)
        if (i) expect(result.reused).toBe(hot ? image.length : 1)
      }
      expect(Number.isFinite(witness)).toBe(true)
      times.sort((a, b) => a - b)
      const mean = times.reduce((p, v) => p + v, 0) / times.length
      const p = (q: number) => +times[Math.ceil(q * times.length) - 1].toFixed(3)
      console.log(JSON.stringify({ label, n: times.length, ms: { mean: +mean.toFixed(3), p50: p(0.5),
        p95: p(0.95), max: p(1) }, witness: +witness.toFixed(10) }))
      model.clear()
    }
    measure('crop-296', 20, false)
    measure('crop-1024', 72, false)
    measure('hot-1024', 72, true)
  })
}
