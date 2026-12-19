import { describe, expect, it } from 'vitest'
import { cameraAt } from './camera'
import { buildFrame } from './frame'
import { rng } from './probes'
import { buildSlices, MAX_DEPTH_RATIO, sphereDepthRange, type DepthItem, type Slice } from './slices'
import { createSpikeGraph, SPIKE_FOV_Y, SPIKE_S_MAX, SPIKE_S_MIN, SPIKE_VIEW_FRAME } from './spike-graph'
import { NEAR_FLOOR_U } from './visibility'

const PAD = 1 + 1e-5

/** Every slice obeys the ratio, slices run far → near without overlap, and each item's (clamped) range is covered by the slices that list it. */
function checkPlan(items: DepthItem[], slices: Slice[], minNear: number) {
  for (const sl of slices) expect(sl.far / sl.near).toBeLessThanOrEqual(MAX_DEPTH_RATIO * PAD)
  for (let i = 1; i < slices.length; i++) expect(slices[i].far).toBeLessThanOrEqual(slices[i - 1].near * PAD * PAD)
  for (const it of items) {
    if (it.far <= minNear) continue
    const lo = Math.max(it.near, minNear)
    const mine = slices.filter((s) => s.keys.includes(it.key))
    expect(mine.length, `${it.key} is in no slice`).toBeGreaterThan(0)
    // Covered: union of its slices spans [lo, far].
    const top = Math.max(...mine.map((s) => s.far))
    const bottom = Math.min(...mine.map((s) => s.near))
    expect(top).toBeGreaterThanOrEqual(it.far)
    expect(bottom).toBeLessThanOrEqual(lo)
    // No slice that intersects it is missing it.
    for (const s of slices) if (Math.min(it.far, s.far) > Math.max(lo, s.near) * 1.001) expect(s.keys).toContain(it.key)
  }
}

describe('depth slices', () => {
  it('puts nested objects at very different depths into separate slices, far first', () => {
    const items = [
      { key: 'galaxy', near: 1e6, far: 3e6 },
      { key: 'hand', near: 0.5, far: 1.5 },
      { key: 'ground', near: 1.4, far: 30 },
    ]
    const slices = buildSlices(items)
    expect(slices.map((s) => s.keys)).toEqual([['galaxy'], ['hand', 'ground']])
    checkPlan(items, slices, 1e-4)
  })

  it('splits one deep object across slices and lists it in each (clipped copies)', () => {
    const items = [{ key: 'patch', near: 0.1, far: 1e8 }]
    const slices = buildSlices(items)
    expect(slices.length).toBe(3)
    for (const s of slices) expect(s.keys).toEqual(['patch'])
    checkPlan(items, slices, 1e-4)
  })

  it('clamps spheres that reach the eye and drops ones behind it', () => {
    expect(sphereDepthRange(-5, 1)).toBeNull()
    expect(sphereDepthRange(0.3, 1)).toEqual({ near: -0.7, far: 1.3 })
    const slices = buildSlices([{ key: 'around', near: -0.7, far: 1.3 }], { minNear: 0.05 })
    expect(slices[0].near).toBeCloseTo(0.05, 6)
  })

  it('random scenes always satisfy the plan invariants', () => {
    const r = rng(7)
    for (let trial = 0; trial < 300; trial++) {
      const items: DepthItem[] = []
      const n = 1 + Math.floor(r() * 8)
      for (let i = 0; i < n; i++) {
        const c = 10 ** (r() * 12 - 3)
        const rad = c * 10 ** (r() * 4 - 3)
        items.push({ key: `n${i}`, near: c - rad, far: c + rad })
      }
      const slices = buildSlices(items, { minNear: 1e-3 })
      checkPlan(items, slices, 1e-3)
    }
  })

  it('the spike needs few slices at every scale (0.01 steps)', () => {
    const graph = createSpikeGraph()
    const vp = { width: 3840, height: 2160, fovY: SPIKE_FOV_Y }
    const hist = new Map<number, number>()
    let worst = { n: 0, s: 0, detail: '' }
    for (let i = Math.ceil(SPIKE_S_MIN * 100); i <= Math.floor(SPIKE_S_MAX * 100); i++) {
      const s = i / 100
      const f = buildFrame(graph, cameraAt(graph, s), vp, { viewFrame: SPIKE_VIEW_FRAME })
      checkPlan([...f.draws.values()], f.slices, NEAR_FLOOR_U)
      const n = f.slices.length
      hist.set(n, (hist.get(n) ?? 0) + 1)
      if (n > worst.n) worst = { n, s, detail: f.slices.map((sl) => `[${sl.near.toPrecision(3)}, ${sl.far.toPrecision(3)}] ${[...new Set(sl.keys.map((k) => k.split(/[#@]/)[0]))].join(',')}`).join(' | ') }
    }
    console.log(`slices per frame: ${[...hist.entries()].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${n}: ${c} frames`).join(', ')}; worst s=${worst.s}: ${worst.detail}`)
    expect(worst.n).toBeLessThanOrEqual(4)
  })
})
