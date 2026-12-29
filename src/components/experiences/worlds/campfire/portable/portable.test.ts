import { describe, expect, it } from 'vitest'
import { FIELDS } from '../fields'
import { D, F, Grid, HEAT, ROOM, SMOKE, STRIDE, T, U, V, W } from './grid'
import { fieldAt, inspect, probe, rotation, textureData } from './measurement'
import { STILL } from '../bed'
import { buildCamp } from './camp'
import { buildHearth, FLOATS_PER_VERTEX } from './hearth'
import { Plume } from './solver'
import { DT, Stepper, type Advance } from './stepper'
import { Water } from './water'

const idle = { count: 0, temperature: 0, diameter: 0, position: [0, 0, 0] as [number, number, number] }
const controls: Advance = { type: 'advance', fuel: 1, gravity: 1, gustUntil: 0, steps: 12, pop: 0, sample: true }

describe('coarse-grid combustion', () => {
  it('builds finite indexed bark, cut ends, coals and a stone ring from the same log layout', () => {
    const grid = new Grid(20)
    expect(grid.hearth.logs.length).toBe(8)
    expect(grid.hearth.stones.length).toBe(14)
    const { vertices, indices } = buildHearth(grid.hearth)
    expect(vertices.every(Number.isFinite)).toBe(true)
    expect(vertices.length % FLOATS_PER_VERTEX).toBe(0)
    expect(indices.every(i => i < vertices.length / FLOATS_PER_VERTEX)).toBe(true)
    const materials = new Set<number>()
    for (let i = 9; i < vertices.length; i += FLOATS_PER_VERTEX) materials.add(Math.floor(vertices[i]))
    expect([...materials]).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('builds the camp around it as one finite mesh, clear of the camera path', () => {
    const { vertices, indices } = buildCamp()
    expect(vertices.every(Number.isFinite)).toBe(true)
    expect(indices.every(i => i < vertices.length / FLOATS_PER_VERTEX)).toBe(true)
    const kinds = new Set<number>()
    let nearest = Infinity
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) {
      const kind = Math.floor(vertices[i + 9])
      kinds.add(kind)
      if (kind === 9) nearest = Math.min(nearest, Math.hypot(vertices[i], vertices[i + 2]))
    }
    expect([...kinds].sort((a, b) => a - b)).toEqual([6, 7, 8, 9, 10, 11, 12])
    // The camera can move 4.6 m away from the fire.
    expect(nearest).toBeGreaterThan(4.4)
  })

  it('keeps probes, heatmaps, and the visual texture in consistent units', () => {
    const grid = new Grid(16)
    const sim = new Plume(grid)
    const i = grid.cell(.1, .67, -.17)
    const index = i * STRIDE
    sim.field.set([1000, .05, .18, .6, .023, .012, 1, 2, 3, .13, 9000], index)
    const values = probe(sim, grid.centre(i))!
    expect(values.temperature).toBeCloseTo(1293)
    expect(values.heatingRate).toBeCloseTo(9000)
    expect(values.age).toBeCloseTo(.1)
    const channels = FIELDS.map(f => fieldAt(grid, sim.field, i, f.id))
    const expected = [values.temperature, values.heatingRate, values.soot, values.fuel * 100,
      values.air * 100, values.speed, values.age! * 1000, values.vorticity]
    channels.forEach((c, j) => expect(c).toBeCloseTo(expected[j]))
    const pixels = textureData(grid, sim.field, new Uint8Array(grid.length * 4))
    expect([...pixels.slice(i * 4, i * 4 + 4)]).toEqual([141, 127, 127, 110])
    expect(probe(sim, [.7, .5, 0])).toBeNull()
    expect(probe(sim, [NaN, .5, 0])).toBeNull()
    expect(probe(sim, grid.centre(grid.solid.indexOf(1)))?.solid).toBe(true)
    expect(probe(sim, [.6, 1.8, .6])?.temperature).toBe(ROOM)
  })

  it('measures a rigid rotation at edges and in the interior without a half-cell bias', () => {
    const grid = new Grid(16)
    const field = new Float32Array(grid.length * STRIDE)
    for (let i = 0; i < grid.length; i++) {
      const [x, y] = grid.centre(i)
      field[i * STRIDE + U] = -y * 2
      field[i * STRIDE + V] = x * 2
    }
    for (const i of [0, grid.cell(.2, .4, .5), grid.length - 1]) {
      expect(rotation(grid, field, i)[2] / grid.dx).toBeCloseTo(4)
    }
  })

  it('responds to a change in supply and burns out with no artificial flame or residual power', () => {
    const grid = new Grid(18), sim = new Plume(grid)
    sim.step(-1); sim.step(.1)
    expect(sim.time).toBe(0)
    const run = (fuel: number, steps: number) => {
      sim.fuel = fuel
      let mean = 0
      for (let i = 0; i < steps; i++) { sim.step(DT); mean += sim.chemicalKw / steps }
      return mean
    }
    const base = run(1, 40)
    expect(base).toBeGreaterThan(30)
    const a = inspect(sim, idle)
    expect(a.maxTemperature).toBeGreaterThan(1000)
    expect(a.yellow).not.toBeNull()
    expect(probe(sim, a.yellow!)!.soot).toBeGreaterThan(0)
    expect(run(2, 30)).toBeGreaterThan(base * 1.2)
    let bounded = true
    for (let i = 0; i < grid.length; i++) {
      const p = i * STRIDE
      bounded = bounded && sim.field[p + T] >= 0 && sim.field[p + T] <= 2100 - ROOM
        && sim.field[p + F] >= 0 && sim.field[p + F] + sim.field[p + D] <= 1.00001
        && sim.field[p + HEAT] >= 0 && Number.isFinite(sim.field[p + W])
        && (!grid.solid[i] || sim.field[p + T] === 0)
    }
    expect(bounded).toBe(true)
    run(0, 54)
    const b = inspect(sim, idle)
    expect(b.chemicalKw).toBeLessThan(.01)
    expect(b.maxTemperature).toBeLessThan(a.maxTemperature)
    expect(b.tip).toBe(0)
    expect(b.tipPosition).toBeNull()
    expect(b.root).toBeNull()
  })

  it('starves under the cover, feeds on a new log and smokes before that', () => {
    const grid = new Grid(18), sim = new Plume(grid)
    const run = (steps: number) => {
      let mean = 0
      for (let i = 0; i < steps; i++) { sim.step(DT); mean += sim.chemicalKw / steps }
      return mean
    }
    const smoke = () => { let sum = 0; for (let i = 0; i < grid.length; i++) sum += sim.field[i * STRIDE + SMOKE]; return sum }
    run(40)
    const base = run(40), haze = smoke()
    sim.effects = { ...STILL, vapour: 1 }
    run(40)
    expect(smoke()).toBeGreaterThan(haze * 2)
    sim.effects = { ...STILL, kindle: 1 }
    run(20)
    expect(run(40)).toBeGreaterThan(base * 1.1)
    sim.effects = { ...STILL, cover: 1 }
    run(30)
    expect(run(20)).toBeLessThan(base * .01)
    expect(sim.tip).toBe(0)
    sim.effects = STILL
    run(40)
    expect(run(40)).toBeGreaterThan(base * .8)
  })

  it('throws water that lands on the coals and then stops', () => {
    const water = new Water()
    let most = 0
    for (let i = 0; i < 60; i++) most = Math.max(most, water.advance(DT, true).length / 6)
    expect(most).toBeGreaterThan(100)
    for (let i = 0; i < 40; i++) water.advance(DT, false)
    expect(water.advance(DT, false).length).toBe(0)
  })

  it('returns independent transferable fields and correctly spaced observations', () => {
    const runner = new Stepper(new Grid(16))
    const a = runner.advance({ ...controls, pop: .8 })
    const b = runner.advance({ ...controls, steps: 6, gustUntil: a.time + 8, gravity: 0 })
    expect(a.time).toBeCloseTo(.30)
    expect(a.fast).toHaveLength(6)
    expect(b.fast[0].time - a.fast[5].time).toBeCloseTo(.05)
    expect(a.metrics!.time).toBe(a.time)
    expect(a.sparks.length).toBeGreaterThan(0)
    expect(a.field.buffer).not.toBe(b.field.buffer)
    expect(runner.sim.gustUntil).toBeCloseTo(a.time + 8)
    runner.advance({ ...controls, steps: 1 })
    expect(runner.sim.gustUntil).toBe(0)
    const c = runner.advance({ ...controls, buffer: a.field.buffer, fuel: 0 })
    expect(c.field.buffer).toBe(a.field.buffer)
    expect(c.field.buffer).not.toBe(runner.sim.field.buffer)
    expect(c.field.every(Number.isFinite)).toBe(true)
  })
})
