import { describe, expect, it } from 'vitest'
import type { SceneProps, Stage } from '../contract'
import { planGrid } from '../evidence'
import { assemble } from './assemble'
import { fold } from './backbone'
import { fixture } from './fixture'
import { gold, mint, piece } from './parts'
import { add, axes, dot, fit, guided, mergedIndex, movingBlock, project, rayPick, type Block, type V } from './space'
import { pixelRatio } from './viewer'
import { paintOrder } from './software'
import { arrive, depart } from './transit'
import { cropCell, featureTone } from './vision'

const stages: Stage[] = ['tokens', 'context', 'vision', 'ced', 'sparse', 'moe', 'engram', 'sample']
const image = {} as HTMLCanvasElement // Only UV layout is inspected. No GL, DOM or pixel readback.
function build(stage: Stage, patch: Partial<SceneProps> = {}, aspect = 1.43) {
  return assemble({ ...fixture(stage), ...(stage === 'vision' ? { picture: image } : {}), ...patch }, aspect)
}

describe('data-bound cutaway geometry', () => {
  it('includes exactly forty backbone plates and separates the two stacks', () => {
    for (const stage of ['tokens', 'ced', 'sparse'] as const) {
      const plates = build(stage).blocks.filter(b => b.surface === 'board')
      expect(plates.map(b => b.pick)).toEqual(Array.from({ length: 40 }, (_, i) => ['layer', i]))
      expect(plates.slice(0, 20).every(b => b.at[1] < 0)).toBe(true)
      expect(plates.slice(20).every(b => b.at[1] > 0)).toBe(true)
    }
  })
  it('reads both source labels from the actual layer rather than the nearest Full', () => {
    for (const layer of [0, 1, 2, 8, 14, 19, 20, 24, 25, 30, 36, 39]) {
      const { layers } = fixture('sparse')
      const parts = build('sparse', { layer }).blocks
      const expected = layers[layer]
      for (const [name, ref] of [['KV', expected.kv], ['IDX', expected.index]] as const) {
        const key = parts.find(b => b.mark?.title === name)
        if (ref == null) expect(key).toBeUndefined()
        else expect(key!.pick).toEqual(['layer', ref])
      }
    }
  })
  it('projects exactly the visible causal text, including an unlit later word', () => {
    const { tokens } = fixture('context')
    const parts = build('context', { selected: 2, attention: tokens.map(() => .1) })
    // Three nonzero positions through the cursor; embedding and hidden paths are distinct.
    expect(parts.paths.filter(line => line.moving)).toHaveLength(5)
    expect(parts.blocks.filter(b => b.pick?.[0] === 'token' && b.mark)).toHaveLength(tokens.length + 1)
  })
  it('keeps E on a fixed scale when only H or the context changes', () => {
    for (const lang of ['zh', 'en'] as const) {
      const a = build('context', fixture('context', lang, 0))
      const b = build('context', fixture('context', lang, 1))
      const vector = (v: typeof a, left: boolean) => v.blocks.filter(block =>
        !block.mark && !block.pick && block.size[2] === .15 && (block.at[0] < 0) === left)
      expect(vector(a, true)).toHaveLength(12)
      expect(vector(b, true)).toEqual(vector(a, true))
      expect(vector(b, false)).not.toEqual(vector(a, false))
      expect(fit(a, 900, 700)).toEqual(fit(b, 900, 700))
    }
    expect(piece(' bank')).toBe('▁bank')
  })
  it('batches one million positions without losing hits at uneven section boundaries', () => {
    for (const length of [1, 127, 128, 129, 100003, 1048576]) {
      const hits = [...new Set([0, Math.floor(length / 3), length - 1])]
      const slots = fold(length, hits)
      expect(slots.length).toBeLessThanOrEqual(96)
      expect(slots.at(0)?.first).toEqual(0)
      expect(slots.at(-1)?.end).toEqual(length)
      expect(slots.every((s, i) => i === 0 || s.first === slots[i - 1].end)).toBe(true)
      expect(slots.map(s => s.count)).toEqual(slots.map(s => hits.filter(h => h >= s.first && h < s.end).length))
    }
    expect(build('sparse').blocks.length).toBeLessThan(360)
  })
  it('keeps a distinct bounded 128-position window across the prefill boundary', () => {
    for (const n of [127, 128, 129, 1048576]) {
      const parts = build('ced', { length: n, position: n - 1 })
      const slots = parts.blocks.filter(b => b.pick?.[0] === 'position' && b.at[1] < 1.6)
      expect(slots.map(b => b.pick![1])).toEqual(Array.from({ length: Math.min(n, 128) }, (_, i) => Math.max(n - 128, 0) + i))
    }
  })
  it('labels the prompt encoder visits and the bounded decoder tail independently', () => {
    const cached = build('ced', { position: 4095, cached: 3072, encoderReplay: 128, replay: 128 })
    const labels = cached.blocks.map(b => b.mark?.title)
    expect(labels).toContain('E 1152')
    expect(labels).toContain('D 128')
  })
  it('does not turn a nearby compressed hit into a hit on the target', () => {
    const tag = (hits: number[]) => build('sparse', { target: 42, position: 4095, layer: 8, hits })
      .blocks.find(b => b.mark?.title === 'T 42')!
    expect(tag([40, 44]).color).not.toBe(mint)
    expect(tag([42]).color).toBe(mint)
  })
  it('shows every worked route, six outputs, and one separate shared expert', () => {
    const { gate } = fixture('moe')
    const parts = build('moe')
    const routed = parts.blocks.filter(b => b.pick?.[0] === 'expert')
    expect(routed).toHaveLength(384)
    expect(routed.filter(b => b.color === gold).map(b => b.pick![1])).toEqual([...gate.selected].sort((a, b) => a - b))
    // Each selected expert and the shared expert have an input and an output.
    expect(parts.paths).toHaveLength((gate.selected.length + 1) * 2)
    expect(parts.blocks.filter(b => b.mark?.title === '+ 1')).toHaveLength(1)
  })
  it('retains the true lookup rows of all miniature hash tables', () => {
    const { buckets } = fixture('engram')
    const seen = build('engram').blocks.map(b => b.mark?.title).filter(s => s?.startsWith('#'))
    expect(seen).toEqual(buckets!.map(i => '#' + i))
  })
  it('uses candidate IDs, including after reordering', () => {
    const sample = fixture('sample', 'en', 1)
    const order = [...sample.candidates].reverse()
    const sampleParts = build('sample', { candidates: order, choice: order[1].id })
    expect(sampleParts.blocks.filter(b => b.mark && b.pick?.[0] === 'candidate').map(b => b.pick![1])).toEqual(order.map(c => c.id))
    expect(sampleParts.blocks.some(b => b.color === gold && b.pick?.[1] === order[1].id)).toBe(true)
  })
})

describe('real input grid and local image picking', () => {
  it('round trips edge coordinates and never stretches partial 3×3 groups', () => {
    for (const [w, h] of [[840, 588], [415, 613], [19, 5500], [40000, 2]]) {
      const g = planGrid(w, h)
      for (const id of [0, Math.floor(g.w * g.h / 2), g.w * g.h - 1]) {
        const { uv, w, h, col, row, slot } = cropCell(g, id)
        expect(mergedIndex(g, uv[0] + uv[2] / 2, uv[1] + uv[3] / 2)).toBe(id)
        expect(uv[2] * g.width).toBeCloseTo(w, 9)
        expect(uv[3] * g.height).toBeCloseTo(h, 9)
        expect([14, 28, 42]).toContain(w)
        expect([14, 28, 42]).toContain(h)
        expect(slot).toEqual(1 + row * (g.w + 1) + col)
      }
    }
  })
  it('reads the actual image feature at the expanded slot without colouring the row break', () => {
    const grid = planGrid(840, 588)
    const slot = grid.w + 2
    const features = new Array<number>(grid.count).fill(0)
    features[slot] = -.73
    const m = build('vision', { grid, imageStep: 2, imageSlot: slot, patch: grid.w, features })
    const match = m.blocks.find(b => b.pick?.[0] === 'patch' && b.pick[1] === grid.w && b.color === featureTone(-.73))
    expect(match).toBeDefined()
    expect(m.blocks.filter(b => b.pick?.[0] === 'slot').every(b => b.color !== featureTone(0))).toBe(true)
  })
  it('has exactly two boundaries and one row delimiter per grid row', () => {
    const grid = planGrid(840, 588)
    const parts = build('vision', { grid, imageStep: 2 })
    const tags = parts.blocks.filter(b => b.pick?.[0] === 'slot').map(b => b.pick![1])
    expect(tags).toEqual([0, ...Array.from({ length: grid.h }, (_, i) => (i + 1) * (grid.w + 1)), grid.count - 1])
    const cells = new Set(parts.blocks.filter(b => b.pick?.[0] === 'patch').map(b => b.pick![1]))
    expect(cells.size).toBe(grid.w * grid.h)
  })
})

describe('camera and quality limits', () => {
  it('keeps software probability bars, patches and raised layers above their substrates', () => {
    const bars = build('sample'), rack = build('sparse')
    const photo = build('vision', { patch: 279, imageStep: 2 })
    for (const yaw of [-.9, .18, .92]) {
      for (const pitch of [-.25, .19, .7]) {
        const { near } = axes({ yaw, pitch, roll: 0 })
        const sorted = paintOrder(bars.blocks, near)
        for (const candidate of fixture('sample').candidates.filter(c => c.p > 0)) {
          const pair = sorted.filter(b => b.pick?.[0] === 'candidate' && b.pick[1] === candidate.id && !b.mark)
          expect(pair).toHaveLength(2)
          expect(pair[0].back).toBe(true)
          expect(pair[1].size[0] / pair[0].size[0]).toBeCloseTo(candidate.p)
        }
        const image = paintOrder(photo.blocks, near)
        const full = image.findIndex(b => b.surface === 'screen')
        const raised = image.findIndex(b => b.photo && !b.photo.grid)
        expect(full).toBeGreaterThanOrEqual(0)
        expect(raised).toBeGreaterThan(full)
        const layers = paintOrder(rack.blocks, near).filter(b => b.surface === 'board').map(b => b.pick![1])
        expect(layers).toEqual(Array.from({ length: 40 }, (_, i) => pitch < 0 ? 39 - i : i))
      }
    }
  })
  it('reuses the same projection basis for gestures and GPU coordinates', () => {
    for (const theta of [-1, -.5, 0, .5, 1]) {
      const { right, up, near } = axes({ yaw: theta, pitch: .3, roll: -.23 })
      expect(dot(up, right)).toBeCloseTo(0, 12)
      expect(dot(near, up)).toBeCloseTo(0, 12)
      expect(dot(near, near)).toBeCloseTo(1, 12)
    }
  })
  it('keeps every initial physical object on screen in wide, square and narrow fields', () => {
    for (const stage of stages) {
      for (const [width, height] of [[920, 720], [350, 305], [390, 844], [480, 255]]) {
        const model = build(stage, {}, width / height)
        const view = fit(model, width, height)
        const inside = model.blocks.every(b => {
          const [x, y] = project(view, b.at)
          return Number.isFinite(x) && Number.isFinite(y) && x > 0 && y > 0 && x < width && y < height
        })
        expect(inside, stage).toBe(true)
      }
    }
  })
  it('leaves a margin around guided close-ups on the short phone viewport', () => {
    for (const stage of stages) {
      const m = build(stage, { focus: true, imageStep: 2, choice: 5275, expert: 308 }, 375 / 207)
      const view = guided(fit(m, 375, 207), m.magnify, -.37, .26)
      const safe = m.blocks.every(b => {
        for (let i = 0; i < 8; i++) {
          const point = b.at.map((c,k) => c + ((i >> k) & 1 ? .5 : -.5) * b.size[k]) as V
          const [x,y] = project(view, point)
          if (x < 2 || x > view.width - 2 || y < 2 || y > view.height - 2) return false
        }
        return true
      })
      expect(safe, stage).toBe(true)
    }
  })
  it('selects the foreground chip at the exact pixel used for rendering', () => {
    const model = build('tokens')
    const hero = model.blocks.find(b => b.mark?.detail === '19416') as Block
    const frame = fit(model, 390, 380)
    const [x, y] = project(frame, add(hero.at, [0, 0, hero.size[2] / 2]))
    expect(rayPick(frame, model.blocks, x, y)).toEqual(['token', 5])
    expect(rayPick(frame, model.blocks, 0, 0)).toBeUndefined()
  })
  it('tracks a selected chip across every chapter and stops the flight for reduced motion', () => {
    for (let i = 0; i < stages.length - 1; i++) {
      const from = { ...fixture(stages[i]), reduced: false }
      const to = { ...fixture(stages[i + 1]), reduced: false }
      const a = build(from.stage), b = build(to.stage)
      const before = fit(a, 815, 700), after = fit(b, 815, 700)
      const flight = depart(before, a, from, to)!
      expect(flight, from.stage).toBeDefined()
      after.carry = arrive(after, b, flight)
      const chip = b.blocks.find(part => part.mark && part.carry)!
      const [x, y] = project(after, movingBlock(after, chip).at)
      expect(x / after.width).toBeCloseTo(flight.x, 8)
      expect(y / after.height).toBeCloseTo(flight.y, 8)
      expect(arrive(after, b, { ...flight, elapsed: 1 })).toBeUndefined()
      expect(depart(before, a, from, { ...to, reduced: true })).toBeUndefined()
    }
  })
  it('limits framebuffer pixels for high DPR and low-power renderers', () => {
    for (const low of [true, false]) {
      for (const [w, h] of [[1080, 1920], [390, 844], [4096, 2160]]) {
        const dpr = pixelRatio(w, h, low, 4)
        expect(dpr * dpr * w * h).toBeLessThanOrEqual((low ? 910000 : 3200000) + .01)
      }
    }
  })
})
