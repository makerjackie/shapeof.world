import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { arcAt, arcLength, bodyFrame, bodyPoint, girth, plantCilia, seeded, tAtArc } from './body'
import { between, bodyLengthsPerSecond, hangingDrop, paramecium, scaleBar, slowdown, stations } from './model'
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
