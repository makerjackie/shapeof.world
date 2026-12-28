import { describe, expect, it } from 'vitest'

import { GRID } from './landscape-model'
import { STILL, Simulation, type Drive } from './simulation'
import { GROWN_YEARS, growthLately, hasStalled } from './story'

const middle = [GRID / 2, GRID / 2] as const
const tables = () => [new Float32Array(GRID * GRID * 4), new Float32Array(GRID * GRID * 4)] as const
/** 一口气走到 until 那一年。 */
function run(simulation: Simulation, drive: Drive) {
  while (simulation.busy(drive)) simulation.advance(drive, 0.25, 1e9)
}

describe('the land behind the picture', () => {
  it('stands still until something moves it, and stops on the year it is told', () => {
    const simulation = new Simulation()
    simulation.start('flat')
    expect(simulation.busy(STILL)).toBe(false)
    run(simulation, { ...STILL, push: middle, speed: 1e6, until: 130_000 })
    expect(simulation.landscape.years).toBeCloseTo(130_000, 0)
    expect(simulation.history.length).toBeGreaterThan(5)
  })

  it('grows a mountain that visibly stops growing', () => {
    const simulation = new Simulation()
    simulation.start('flat')
    run(simulation, { ...STILL, push: middle, speed: 1e6, until: 500_000 })
    expect(hasStalled(simulation.history)).toBe(false)
    expect(growthLately(simulation.history)).toBeGreaterThan(1200)
    run(simulation, { ...STILL, push: middle, speed: 1e6, until: GROWN_YEARS })
    expect(hasStalled(simulation.history)).toBe(true)
  }, 30_000)

  it('hands over finite numbers, the sea below zero and rivers that reach a neighbour', () => {
    const simulation = new Simulation()
    simulation.start('flat')
    run(simulation, { ...STILL, push: middle, speed: 1e6, until: 300_000 })
    const frame = simulation.frame(...tables())
    expect(frame.land.every(Number.isFinite)).toBe(true)
    expect(frame.river.every(Number.isFinite)).toBe(true)
    expect(frame.land[0]).toBeLessThan(0)
    expect(frame.summit).toBeGreaterThan(800)
    expect(Math.hypot(frame.peak[0] - middle[0], frame.peak[1] - middle[1])).toBeLessThan(30)
    expect(frame.river.reduce((most, value) => Math.max(most, Math.abs(value)), 0)).toBeLessThan(2)
  })
})
