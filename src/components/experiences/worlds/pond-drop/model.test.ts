import { expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { arcAt, arcLength, bodyFrame, bodyPoint, girth, plantCilia, seeded, tAtArc } from './body'
import { bacterium, between, bodyLengthsPerSecond, euglena, halfHeights, hangingDrop, paramecium, ringSlices, scaleBar, slowdown, stations, statorTeeth, statorTurn, volvox } from './model'
import { middleLine, motorSeat, roots } from './Bacterium'
import { createPaths, onPath, wallAt } from './Water'

it('swims six body lengths a second', () => {
  expect(Math.round(bodyLengthsPerSecond)).toBe(6)
})

it('hangs a drop of ordinary size that narrows towards the leaf', () => {
  const drop = hangingDrop()
  expect(drop.microlitres).toBeGreaterThan(15)
  expect(drop.microlitres).toBeLessThan(50)
  expect(drop.outline.at(-1)!.r).toBeLessThan(drop.radius / 2)
})

it('keeps every swimmer in the water', () => {
  for (const path of createPaths(seeded(77))) {
    for (let i = 0; i < 200; i++) {
      const { x, y, z } = onPath(path, i / 200 * Math.PI * 2, new Vector3())
      expect(Math.hypot(x, z)).toBeLessThan(wallAt(y) - paramecium.length / 2)
    }
  }
})

it('keeps the measured length and width', () => {
  expect(bodyPoint(0, 0).x - bodyPoint(1, 0).x).toBeCloseTo(paramecium.length)
  const widest = Math.max(...Array.from({ length: 200 }, (_, i) => girth(i / 200) * 2))
  expect(widest).toBeCloseTo(paramecium.width, 0)
})

it('points every normal outward and measures along the skin', () => {
  const normal = new Vector3(), back = new Vector3()
  for (const t of [0.05, 0.3, 0.5, 0.9]) {
    for (const turn of [0, 1.5, 3, 4.6]) {
      bodyFrame(t, turn, normal, back)
      expect(normal.length()).toBeCloseTo(1)
      expect(Math.abs(normal.dot(back))).toBeLessThan(0.02)
      expect(back.x).toBeLessThan(0.1)
    }
  }
  expect(tAtArc(arcAt(0.4))).toBeCloseTo(0.4, 2)
  expect(arcLength).toBeGreaterThan(paramecium.length)
})

it('plants thousands of cilia, not hundreds', () => {
  const count = plantCilia(seeded(1)).length
  expect(count).toBeGreaterThan(3500)
  expect(count).toBeLessThan(7000)
})

it('slows down as it closes in and labels with round lengths', () => {
  expect(slowdown(0)).toBeCloseTo(1)
  expect(slowdown(stations.length - 1)).toBeCloseTo(stations.at(-1)!.slow)
  expect(between([100, 1], 0.5)).toBeCloseTo(10)
  expect(scaleBar(2, 130)).toEqual({ micrometres: 50, pixels: 100 })
})

it('gets closer at every station', () => {
  for (const [aspect, tilt] of [[1.6, 0.31], [0.46, 1.06]] as const) {
    const heights = halfHeights(aspect, { width: 0.76, height: 0.86 }, tilt)
    expect(heights).toHaveLength(stations.length)
    heights.slice(1).forEach((height, i) => expect(height).toBeLessThan(heights[i]!))
  }
})

it('turns the stators the same way whichever way the ring goes', () => {
  const step = 0.01, gear = ringSlices / statorTeeth
  const forward = statorTurn(1 + step, 0.5, 0) - statorTurn(1, 0.5, 0)
  const reversed = statorTurn(1 - step, 0.5, 1) - statorTurn(1, 0.5, 1)
  expect(forward).toBeCloseTo(-gear * step, 6)
  expect(Math.sign(reversed)).toBe(Math.sign(forward))
  for (let round = 0; round < 6; round += 0.37) expect(Math.abs(statorTurn(round, 0.5, 1) - statorTurn(round, 0.5, 0))).toBeLessThanOrEqual(Math.PI / statorTeeth + 1e-9)
})

it('roots every flagellum in the skin and gathers them behind the cell', () => {
  const point = new Vector3(), seat = new Vector3()
  roots.forEach((root, i) => {
    middleLine(i, 0, 0.4, 2, 0, point)
    expect(point.x).toBeCloseTo(root.x, 3)
    expect(Math.hypot(point.y, point.z)).toBeCloseTo(bacterium.width / 2, 2)
    middleLine(i, 5, 0.4, 2, 0, point)
    expect(point.x).toBeLessThan(-bacterium.length)
    expect(Math.hypot(point.y, point.z)).toBeLessThan(0.3)
  })
  motorSeat(0.4, seat, new Quaternion())
  expect(middleLine(0, 0, 0.4, 2, 0, point).distanceTo(seat)).toBeLessThan(1e-6)
})

it('keeps the sizes of the neighbours in proportion', () => {
  expect(volvox.length).toBeGreaterThan(paramecium.length)
  expect(euglena.length).toBeLessThan(paramecium.length / 4)
  expect(euglena.whip / euglena.length).toBeCloseTo(0.95, 1)
})
