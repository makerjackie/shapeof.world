import { describe, expect, it } from 'vitest'
import { reaction, type ReactionId } from '../chemistry/atlas'
import type { LabFrame } from '../frame'
import { drawReaction, reactionPath } from './atlas'

const ids: ReactionId[] = ['neutral', 'copper', 'iron', 'plate', 'chalk', 'oxygen', 'lime', 'silver']
const identities = (snapshot: ReturnType<typeof reactionPath>) =>
  snapshot.sites.map(a => a.id + ':' + a.element).sort()

describe('additional net events in the microscope', () => {
  it.each(ids)('%s can be scrubbed in both directions without creating or losing atoms', id => {
    const event = reaction(id, 3)
    const original = JSON.stringify(event)
    const start = reactionPath(event, 0)
    const end = reactionPath(event, 1)
    const expected = identities(start)
    expect(new Set(expected).size).toBe(expected.length)
    expect(end.labels).not.toEqual(start.labels)
    for (const p of [0, .21, .49, .5, .8, 1, .41, .22, 0]) {
      const snapshot = reactionPath(event, p)
      expect(identities(snapshot)).toEqual(expected)
      expect(snapshot.sites.some(s => s.id === snapshot.focus)).toBe(true)
      for (const s of snapshot.sites) {
        expect(Math.hypot(s.p[0], s.p[1]) + s.r).toBeLessThan(1)
      }
      for (const edge of snapshot.edges) {
        expect(snapshot.sites.includes(edge.a) && snapshot.sites.includes(edge.b)).toBe(true)
      }
    }
    expect(reactionPath(event, 0)).toEqual(start)
    expect(JSON.stringify(event)).toBe(original)
  })

  it('transfers the same proton from hydronium to hydroxide', () => {
    const event = reaction('neutral', 8)
    expect(reactionPath(event, 0).edges.find(e => e.b.id === 'proton')?.a.id).toBe('left')
    const end = reactionPath(event, 1)
    expect(end.edges.find(e => e.b.id === 'proton')?.a.id).toBe('right')
    expect(end.sites.filter(s => s.element === 'H')).toHaveLength(4)
    expect(end.edges).toHaveLength(4)
  })

  it('follows the two incoming hydroxides or three as appropriate', () => {
    for (const [id, n] of [['copper', 2], ['iron', 3]] as const) {
      const end = reactionPath(reaction(id, 12), 1)
      expect(end.sites.filter(s => s.element === 'O')).toHaveLength(n)
      expect(end.sites.filter(s => s.element === 'H')).toHaveLength(n)
      expect(end.edges.filter(edge => edge.style === 'ion')).toHaveLength(n)
    }
  })

  it('replaces metallic iron with copper and keeps the catalyst outside the peroxide reaction', () => {
    const plate = reaction('plate', 1)
    expect(reactionPath(plate, 0).sites.filter(s => s.metal).map(s => s.element)).toEqual(['Fe'])
    expect(reactionPath(plate, 1).sites.filter(s => s.metal).map(s => s.element)).toEqual(['Cu'])
    const oxygen = reaction('oxygen', 2)
    const products = reactionPath(oxygen, 1)
    expect(products.edges.filter(e => e.style === 'double')).toHaveLength(1)
    expect(products.edges.filter(e => e.b.element === 'H')).toHaveLength(4)
    expect(products.labels).toContainEqual(reactionPath(oxygen, 0).labels.find(t => t.formula === 'MnO₂'))
    expect(products.sites.map(s => s.element).sort()).toEqual(['H','H','H','H','O','O','O','O'])
  })

  it('switches to the second lime event only after the stock is consumed', () => {
    const first = reactionPath(reaction('lime', 8), 1)
    expect(first.facet).toBeGreaterThan(0)
    expect(first.labels.some(t => t.formula === 'CaCO₃(s)')).toBe(true)
    const event = reaction('lime', 9)
    const before = reactionPath(event, 0), after = reactionPath(event, 1)
    expect(identities(after)).toEqual(identities(before))
    expect(after.facet).toBe(0)
    expect(after.labels.some(t => t.formula === '2 HCO₃⁻')).toBe(true)
    expect(after.sites.map(s => s.element).sort()).toEqual(['C','C','Ca','H','H','O','O','O','O','O','O'])
  })

  it('renders no active event before a dose and restores the caller’s canvas state', () => {
    let count = 0, balance = 0
    const gradient = { addColorStop() {} }
    const ctx = new Proxy({
      globalAlpha: 1,
      save: () => { count++; balance++ }, restore: () => { balance-- },
      createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    }, { get: (obj, key) => Reflect.get(obj, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D
    for (const id of ids) {
      const frame = {
        active: { reaction: reaction(id, 0) },
        lens: { progress: 0, radius: 130, center: { x: 192, y: 380 } },
        reduced: false, quality: 'high',
      } as LabFrame
      const before = count
      drawReaction(ctx, frame)
      expect(count).toBe(before)
      frame.active.reaction = reaction(id, 10)
      for (const progress of [0, .5, 1]) {
        frame.lens.progress = progress
        drawReaction(ctx, frame)
        expect(balance).toBe(0)
      }
      expect(count).toBeGreaterThan(before)
    }
  })
})
