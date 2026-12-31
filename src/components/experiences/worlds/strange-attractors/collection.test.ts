import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { CLASSIC, rk4, type Point } from './model'
import { examples, evolve, field, nameWords, scales, SHAPES, standard } from './collection'
import { packed, start, type Visit } from './story'

const reopen = (v: Visit) => start(decodeShareState(encodeShareState(packed(v))))

describe('five drawers', () => {
  it('keeps the original two windings and the signs of the other four flows', () => {
    const p: Point = [1, 2, 3]
    expect(evolve('lorenz', p)).toEqual(rk4(p))
    expect(field('rossler', p)).toEqual([-5, 1.4, .2 + 3 * (1 - 5.7)])
    expect(field('wang', p)).toEqual([6.2, -.01 - .8 - 3, -5])
    expect(field('thomas', p)).toEqual([Math.sin(2) - .185, Math.sin(3) - .37, Math.sin(1) - .185 * 3])
    expect(field('chua', p)[0]).toBeCloseTo(15.6 * (1 + 8 / 7))
    expect(field('chua', [2, 0, 0])[0]).toBeCloseTo(15.6 * (-2 + 8 / 7 + 5 / 7))
    expect(field('chua', [-2, 0, 0])[0]).toBeCloseTo(-field('chua', [2, 0, 0])[0])
    expect(field('chua', p).slice(1)).toEqual([2, -56])
  })

  it.each(SHAPES)('keeps the %s specimen bounded and moving after its transient', shape => {
    const { h, seed, warm } = examples[shape]
    const rule = standard(shape)
    let p = seed
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (let j = 0; j < Math.ceil(warm / h) + 12000; j++) {
      p = evolve(shape, p, h, rule)
      if (j * h >= warm) p.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v) })
    }
    for (let i = 0; i < 3; i++) {
      expect(hi[i] - lo[i]).toBeGreaterThan(.2)
      expect(Math.max(hi[i], -lo[i])).toBeLessThan(60)
    }
  })
})

describe('links to the observatory', () => {
  it('drops legacy camera, equation and chapter data at the new opening', () => {
    expect(start({ shape: 'rossler', scene: 'own', step: '4', sigma: '6', rho: '170' })).toEqual(start())
    expect(start({ room: '1', scene: 'dial', beta: 'Infinity', rho: '1e100' }).rules).toEqual(CLASSIC)
    expect(start({ room: '1', scene: 'own', shape: 'missing', sigma: '0' }).rules).toEqual(CLASSIC)
  })

  it('restores the selected glass and the dial transition, and opens a lit copy at night', () => {
    const glass = start({ room: '1', scene: 'slice', z: '26.02', zoom: '2' })
    const dials = start({ room: '1', scene: 'dial', rho: '166.1' })
    const night = start({ room: '1', scene: 'night', shape: 'chua' })
    expect(reopen(glass)).toEqual(glass)
    expect(reopen(dials)).toEqual(dials)
    expect(reopen(night)).toEqual({ ...night, view: 'own' })
  })

  it.each(SHAPES)('preserves all 441 names and exact dial settings for %s through the site encoder', shape => {
    const drawer = start({ room: '1', scene: 'drawers', shape })
    expect(reopen(drawer)).toEqual(drawer)
    const copy = start({ room: '1', scene: 'own', shape })
    const stops = scales[shape], names = new Set<number>()
    for (const sigma of stops.sigma) for (const rho of stops.rho) for (const beta of stops.beta) {
      const rules = { sigma, rho, beta }
      const restored = reopen({ ...copy, rules })
      expect(restored.shape).toBe(shape)
      expect(restored.rules).toEqual(rules)
      const words = nameWords(restored.shape, restored.rules)
      expect(words).toEqual(nameWords(shape, rules))
      expect(words.every(n => Number.isInteger(n) && n >= 0 && n < 21)).toBe(true)
      names.add(words[0] * 21 + words[1])
    }
    expect(names.size).toBe(441)
  })
})
