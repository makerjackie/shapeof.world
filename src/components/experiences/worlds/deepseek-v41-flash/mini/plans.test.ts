import { describe, expect, it } from 'vitest'
import { layers } from '../evidence'
import { cedPlan, sparsePlan } from './index'

describe('CED · token-layer visits, not time', () => {
  it.each([0, 1, 127, 128, 129, 4096])('counts the bounded tail for a %i-position prompt', prompt => {
    const plan = cedPlan(prompt + 3, prompt - 1)
    expect(plan.replay).toBe(Math.min(prompt, 128))
    expect(plan.replayStart).toBe(Math.max(0, prompt - 128))
    expect(plan.replay + plan.skipped).toBe(prompt)
    expect(plan.decoderGlobal).toBe(prompt)
    expect(plan.encoder).toBe(prompt)
    expect(plan.decode).toBe(3)
    expect(plan.decodeVisits).toBe(3 * 40)
    expect(plan.optimizedPrefill).toBe(20 * (prompt + Math.min(prompt, 128)))
    expect(plan.referencePrefill).toBe(40 * prompt)
    expect(plan.optimized).toBe(plan.reference - plan.skipped * 20)
  })

  it('models a global prefix hit separately from both local replays', () => {
    const p = cedPlan(4097, 4095, 4000)
    expect(p.reusedGlobal).toBe(4000)
    expect(p.newGlobal).toBe(96)
    expect(p.encoderReplayStart).toBe(3872)
    expect(p.encoder).toBe(128 + 96)
    expect(p.replayStart).toBe(3968)
    expect(p.optimized).toBe(20 * (128 + 96 + 128) + 40)
    expect(cedPlan(8, 7, 500).encoderReplay).toBe(8)
  })
})

/** An intentionally literal full scan. It does not use the optimized periodic
 * enumeration or candidate thresholds in plans.ts. Positions are compressed. */
function scan(n: number, key: number, shift: number, restricted: boolean) {
  const a = Array.from({ length: n }, (_, i) => i)
  function d(i: number, center: number) {
    const diff = Math.abs(i - center) % 2048
    return Math.min(diff, 2048 - diff)
  }
  const blocks = new Map<number, number>()
  for (const i of a) {
    const block = Math.floor(i / 8)
    blocks.set(block, Math.max(blocks.get(block) ?? -Infinity, -d(i, key)))
  }
  const newest = Math.floor((n - 1) / 8)
  blocks.set(newest, Infinity)
  const kept = new Set(Array.from(blocks.keys()).sort((a, b) =>
    blocks.get(b)! - blocks.get(a)! || a % 256 - b % 256 || b - a).slice(0, 2048))
  const candidateKeys = a.filter(i => kept.has(Math.floor(i / 8)))
  const hits = (restricted ? candidateKeys : a).sort((a, b) =>
    d(a, key + shift) - d(b, key + shift) || a % 2048 - b % 2048 || b - a)
    .slice(0, 512).sort((a, b) => a - b)
  return { hits, candidates: candidateKeys.length, blocks: kept.size }
}

describe('CSA2 · real capacities with deliberately synthetic index scores', () => {
  it('counts the query itself, clips before position zero and exposes no incomplete pair', () => {
    for (const length of [0, 1, 2, 127, 128, 129]) {
      const local = sparsePlan(length - 1, layers[1], 0)
      expect([local.start, local.end]).toEqual([Math.max(0, length - 128), length])
      expect(local.hits).toEqual([])
      expect(local.found).toBe(length > 0 && length <= 128)
      const encoder = sparsePlan(length - 1, layers[2])
      expect(encoder.available).toBe(Math.floor(length / 2))
      expect(encoder.hits.every(i => i % 2 === 0 && i + 1 < length)).toBe(true)
      expect(sparsePlan(length - 1, layers[20], length).found).toBe(false)
    }
  })

  it('matches exhaustive block maxima, latest-block pinning and position ranking exactly', () => {
    for (const [n, target, source, shift] of [
      [513, 42, 20, 0], [16403, 2047, 24, 17], [17287, 1024, 28, -25],
      [32768, 0, 32, 91], [103019, 3, 36, -173],
    ]) {
      const compact = sparsePlan(n - 1, layers[source], target)
      const reference = scan(n, target, shift, source > 20)
      expect(compact.hits).toEqual(reference.hits)
      expect(compact.candidates).toBe(reference.candidates)
      expect(compact.blocks).toBe(reference.blocks)
    }
  })

  it('does not mistake Full for dense attention or Reuse for rescoring', () => {
    const full = sparsePlan(65535, layers[20])
    const changed = sparsePlan(65535, layers[24])
    expect(full.available).toBe(65536)
    expect(full.hits).toHaveLength(512)
    expect(full.restricted).toBe(false)
    expect(changed.restricted).toBe(true)
    expect(changed.candidates).toBe(2048 * 8)
    expect(changed.hits).not.toEqual(full.hits)
    for (const layer of layers.filter(row => row.kind === 'Reuse')) {
      expect(sparsePlan(65535, layer)).toEqual(sparsePlan(65535, layers[layer.index!]))
    }
  })

  it('folds a million positions while preserving a real miss in the worked retrieval example', () => {
    const full = sparsePlan(1048575, layers[20])
    const later = sparsePlan(1048575, layers[24])
    expect(full.start).toBe(1048448)
    expect(full.hits).toHaveLength(512)
    expect(full.localFound).toBe(false)
    expect(full.globalFound).toBe(true)
    expect(later.found).toBe(false)
    expect(later.hits).toHaveLength(512)
    expect(new Set(later.hits).size).toBe(512)
    expect(later.hits.every((p, i, all) => p >= 0 && p < later.end && (!i || p > all[i - 1]))).toBe(true)
  })
})
