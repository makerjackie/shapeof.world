import { describe, expect, it } from 'vitest'

import {
  CRITICAL_SLOPE,
  GRID,
  createLandscape,
  isBoundary,
  maxHeight,
  paintHardRock,
  pressUplift,
  riverCellCount,
  route,
  step,
  type Landscape,
} from './landscape-model'

/** 小一点的地块，格子大一点：算得快，还是 25 公里宽。 */
const SIZE = 64
const CELL = 400
const PALM = (SIZE / 5) * CELL
const small = (size = SIZE) => createLandscape(size, 7, CELL)

function press(landscape: Landscape, years: number, rain = 1) {
  const dt = 4000
  for (let t = 0; t < years; t += dt) {
    pressUplift(landscape, SIZE / 2, SIZE / 2, PALM)
    step(landscape, dt, rain)
  }
  return landscape
}
const grow = (years: number, rain = 1) => press(small(), years, rain)

describe('landscape model', () => {
  it('starts as low land with the sea fixed at the edges', () => {
    const landscape = createLandscape()
    expect(landscape.size).toBe(GRID)
    expect(maxHeight(landscape)).toBeLessThan(150)
    for (let i = 0; i < landscape.height.length; i += 1) {
      if (isBoundary(landscape.size, i)) expect(landscape.sea[i]).toBe(1)
      if (landscape.sea[i]) expect(landscape.height[i]).toBe(0)
    }
  })

  it('routes every cell downhill to the sea', () => {
    const landscape = small(48)
    route(landscape, 1)
    const { size, receiver, height, sea } = landscape
    for (let i = 0; i < height.length; i += 1) {
      let at = i
      let hops = 0
      while (receiver[at] !== at) {
        expect(height[receiver[at]]).toBeLessThan(height[at])
        at = receiver[at]
        hops += 1
        expect(hops).toBeLessThan(size * size)
      }
      expect(sea[at]).toBe(1)
    }
  })

  it('handles every cell once, and always the lower one first', () => {
    const landscape = grow(200_000)
    const { order, receiver } = landscape
    const place = new Int32Array(order.length).fill(-1)
    order.forEach((cell, index) => { place[cell] = index })
    expect(place.includes(-1)).toBe(false)
    for (let i = 0; i < order.length; i += 1) if (receiver[i] !== i) expect(place[receiver[i]]).toBeLessThan(place[i])
  })

  it('conserves drainage area: everything that falls reaches the sea', () => {
    const landscape = small(40)
    route(landscape, 2)
    const { area, receiver, sea } = landscape
    let reachingSea = 0
    let dry = 0
    for (let i = 0; i < area.length; i += 1) {
      if (sea[i]) continue
      dry += 1
      if (sea[receiver[i]]) reachingSea += area[i]
    }
    expect(reachingSea).toBeCloseTo(dry * CELL * CELL * 2, -3)
  })

  it('rises while pushed, then levels off where uplift and erosion balance', () => {
    const early = maxHeight(grow(400_000))
    const late = maxHeight(grow(2_400_000))
    const later = maxHeight(grow(3_200_000))
    expect(early).toBeGreaterThan(300)
    expect(late).toBeGreaterThan(early)
    // Steady state: another 800 000 years of pushing changes the summit by under 10%.
    expect(Math.abs(later - late) / late).toBeLessThan(0.1)
    expect(late).toBeGreaterThan(800)
    expect(late).toBeLessThan(5000)
  })

  it('carves a branching river network instead of one channel', () => {
    const landscape = grow(1_200_000)
    expect(riverCellCount(landscape)).toBeGreaterThan(60)
    const upstream = new Uint8Array(landscape.area.length)
    let forks = 0
    for (let i = 0; i < landscape.area.length; i += 1) {
      const down = landscape.receiver[i]
      if (down === i || landscape.sea[down] || landscape.area[i] < 2e6) continue
      upstream[down] += 1
      if (upstream[down] === 2) forks += 1
    }
    expect(forks).toBeGreaterThan(10)
  })

  it('stops at a lower summit when it rains more', () => {
    const dry = maxHeight(grow(2_400_000, 0.5))
    const wet = maxHeight(grow(2_400_000, 2.5))
    expect(wet).toBeLessThan(dry * 0.75)
  })

  it('wears down once the pushing stops', () => {
    const landscape = grow(1_600_000)
    const peak = maxHeight(landscape)
    for (let t = 0; t < 2_000_000; t += 4000) step(landscape, 4000)
    expect(maxHeight(landscape)).toBeLessThan(peak * 0.7)
  })

  it('leaves hard rock standing higher than the soft rock around it', () => {
    const soft = grow(1_600_000)
    const hard = small()
    paintHardRock(hard, SIZE / 2, SIZE / 2, (SIZE / 6) * CELL)
    press(hard, 1_600_000)
    expect(maxHeight(hard)).toBeGreaterThan(maxHeight(soft) * 1.3)
  })

  it('lets slopes that are too steep slide down', () => {
    const landscape = grow(1_600_000)
    const { height, receiver, run, size } = landscape
    let steepest = 0
    for (let i = 0; i < height.length; i += 1) {
      const r = receiver[i]
      if (r === i) continue
      const k = (((r / size) | 0) - ((i / size) | 0) + 1) * 3 + (r % size) - (i % size) + 1
      steepest = Math.max(steepest, (height[i] - height[r]) / (CELL * run[i * 8 + (k > 4 ? k - 1 : k)]))
    }
    expect(steepest).toBeLessThan(CRITICAL_SLOPE * 1.5)
  })

  it('drops sediment where the rivers leave the mountain', () => {
    const { silt, height } = grow(1_200_000)
    let low = 0
    let high = 0
    for (let i = 0; i < silt.length; i += 1) if (silt[i] > 5) height[i] < 400 ? (low += 1) : (high += 1)
    expect(low).toBeGreaterThan(20)
    expect(low).toBeGreaterThan(high * 3)
  })

  it('accounts eroded rock as volume carried to the sea', () => {
    const landscape = grow(800_000)
    expect(landscape.erodedM3).toBeGreaterThan(0)
    expect(landscape.years).toBe(800_000)
  })
})
