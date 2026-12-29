import { describe, expect, it } from 'vitest'
import { FOOT, TOP } from '../model'
import { pose } from './camera'
import { CENTRE, crest, heightAt, LAKE, LOOKOUT, reach } from './terrain'
import { DWARF, grow, LEAF, SPECIES, type Species } from './trees'

describe('the slope', () => {
  it('climbs the whole way along the path, close to the height on the ruler', () => {
    let last = 0
    for (let h = FOOT; h <= 2650; h += 25) {
      const c = crest(reach(h)), y = heightAt(c.x, c.z)
      expect(Math.abs(y - h)).toBeLessThan(45)
      expect(y).toBeGreaterThan(last - 6); last = y
    }
  })
  it('holds the lake inside the rim', () => {
    expect(heightAt(CENTRE.x, CENTRE.z)).toBeLessThan(LAKE)
    expect(heightAt(CENTRE.x - 1100, CENTRE.z)).toBeGreaterThan(LAKE + 250)
  })
  it('looks down on the lake from the top, with nothing in the way', () => {
    const { at } = pose('climb', TOP, false), far = Math.hypot(CENTRE.x - at[0], CENTRE.z - at[2])
    // The far half of the water, straight ahead of the shelf.
    for (let t = 6; t < far + 250; t += 6) { const x = at[0] + LOOKOUT.fx * t, z = at[2] + LOOKOUT.fz * t; expect(heightAt(x, z)).toBeLessThan(at[1] - (at[1] - LAKE) * t / (far + 250) + (t > far ? 8 : 0)) }
  })
  it('never puts the camera inside the mountain', () => {
    for (const tall of [true, false]) {
      for (let h = FOOT; h <= TOP; h += 13) { const { at } = pose('climb', h, tall); expect(at[1] - heightAt(at[0], at[2])).toBeGreaterThan(1.4) }
      for (const shot of ['foot', 'far'] as const) { const { at } = pose(shot, FOOT, tall); expect(at[1] - heightAt(at[0], at[2])).toBeGreaterThan(20) }
    }
  })
})
describe('the trees', () => {
  const size = (species: Species, variant = 0) => {
    const p = grow(species, variant, .3, [-.5, .36, -.79]); let wide = 0, high = 0
    for (let i = 0; i < p.leaves.length; i += LEAF) { wide = Math.max(wide, Math.abs(p.leaves[i])); high = Math.max(high, p.leaves[i + 1]) }
    return { wide, high, frame: p.frame, half: p.half ?? p.frame / 3 + .35, leaves: p.leaves }
  }
  it('fit inside their pictures', () => {
    for (const species of SPECIES) for (const variant of [0, 1, 2]) { const { wide, high, frame, half } = size(species, variant); expect(high).toBeLessThan(frame); expect(wide).toBeLessThan(half) }
  })
  it('keep their outlines: spires are slim, the birch at the treeline is wider than it is high', () => {
    expect(size('fir').wide * 2 / size('fir').high).toBeLessThan(.32)
    expect(size('oak').wide * 2 / size('oak').high).toBeGreaterThan(.5)
    const bent = size('erman', 2); expect(bent.wide * 2).toBeGreaterThan(bent.high)
  })
  it('creep along the ground at the treeline, every crown on the lee side of its root', () => {
    for (const variant of [0, 1, 2]) {
      const { leaves, high } = size('dwarf', variant); let lee = 0, far = 0
      for (let i = 0; i < leaves.length; i += LEAF) { if (leaves[i] < DWARF.root) lee++; far = Math.max(far, DWARF.root - leaves[i]) }
      expect(lee / (leaves.length / LEAF)).toBeGreaterThan(.9); expect(far).toBeGreaterThan(high * 1.3)
    }
  })
})
