import { describe, expect, it } from 'vitest'
import { FOOT, TOP } from '../model'
import { pose } from './camera'
import { CENTRE, crest, heightAt, LAKE, reach } from './terrain'
import { grow, LEAF, SPECIES, type Species } from './trees'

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
    return { wide, high, frame: p.frame }
  }
  it('fit inside their pictures', () => {
    for (const species of SPECIES) for (const variant of [0, 1, 2]) { const { wide, high, frame } = size(species, variant); expect(high).toBeLessThan(frame); expect(wide).toBeLessThan(frame / 3 + .35) }
  })
  it('keep their outlines: spires are slim, the birch at the treeline is wider than it is high', () => {
    expect(size('fir').wide * 2 / size('fir').high).toBeLessThan(.32)
    expect(size('oak').wide * 2 / size('oak').high).toBeGreaterThan(.5)
    const bent = size('erman', 2); expect(bent.wide * 2).toBeGreaterThan(bent.high)
  })
})
