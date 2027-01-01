// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { Euler, Group, Quaternion, Vector2, Vector3 } from 'three'
import { Hand } from './Hand'
import type { Exhibit } from './objects'
import { level, Sediment, volumeFraction } from './sediment'
import { gesture, pose, projection, wallRay, resonance } from './motion'
import { hourLine } from './sundial'

describe('an equilateral prism held in the window', () => {
  const direction = (amount: number) => {
    const [x, y, z] = pose.rainbow
    const { tilt, turn, roll } = gesture('rainbow', amount, 0)
    return new Quaternion().setFromEuler(new Euler(x + tilt, y + turn, z + roll, 'YXZ'))
  }
  it('projects only when light can leave the glass and reach the plaster', () => {
    expect(projection(direction(0), new Vector2()).x).toBe(0)
    expect(projection(direction(1), new Vector2()).x).toBeGreaterThan(0.8)
  })
  it('gives the symmetric central ray its minimum deviation and bends the blue farther', () => {
    const q = direction(1)
    const n = 1.62408,
      incidence = Math.asin(n / 2)
    const ray = new Vector3(Math.sin(incidence), Math.cos(incidence), 0).applyQuaternion(q)
    const sent = [1.61503, n, 1.63208].map((index) => wallRay(q, index)!)
    for (const r of sent) expect(r.length()).toBeCloseTo(1, 8)
    const [red, green, blue] = sent.map((r) => ray.angleTo(r))
    expect(green).toBeCloseTo(2 * incidence - Math.PI / 3, 8)
    expect(red).toBeLessThan(green)
    expect(blue).toBeGreaterThan(green)
    expect(blue - red).toBeGreaterThan(0.025)
  })
})

describe('horizontal pocket sundial', () => {
  it('puts the style on the noon line and reads civil time on both halves of the dial', () => {
    expect(hourLine(6)).toBeCloseTo(-Math.PI / 2)
    expect(hourLine(12)).toBe(0)
    expect(hourLine(18)).toBeCloseTo(Math.PI / 2)
    expect(Math.abs(hourLine(0))).toBeCloseTo(Math.PI)
    expect(Math.tan(hourLine(15))).toBeCloseTo(Math.sqrt(0.5))
    for (let i = 1; i <= 720; i++) expect(hourLine(12 - i / 60)).toBeCloseTo(-hourLine(12 + i / 60), 9)
  })
})

describe('water and sediment in a tilted cylinder', () => {
  it('conserves both volumes from upright to upside down, also on its side', () => {
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI
      const n = new Vector3(0.8 * Math.sin(a), Math.cos(a), 0.6 * Math.sin(a))
      const heights = [0.346, 0.5, 0.784].map((fill) => {
        const h = level(n, fill).w
        expect(volumeFraction(n, h)).toBeCloseTo(fill, 4)
        expect(volumeFraction(n.clone().negate(), -h)).toBeCloseTo(1 - fill, 4)
        return h
      })
      expect(heights[0]).toBeLessThan(heights[1])
      expect(heights[1]).toBeCloseTo(-6.09 * n.y, 4)
      expect(heights[2]).toBeGreaterThan(heights[1])
    }
  })
  it('lets the water turn before the silt, settles and respects reduced motion', () => {
    const sample = new Sediment(),
      dir = new Vector3(1, 0, 0)
    expect(sample.update(dir, 0.12, false)).toBe(true)
    expect(sample.top.value.x).toBeGreaterThan(sample.bottom.value.x)
    expect(sample.floaters.value).toBeGreaterThan(0)
    for (let i = 0; i < 220; i++) sample.update(dir, 0.025, false)
    expect(sample.update(dir, 0.025, false)).toBe(false)
    expect(sample.bottom.value.x).toBeCloseTo(1, 6)
    expect(sample.update(new Vector3(0, 1, 0), 0.01, true)).toBe(false)
    expect(sample.floaters.value).toBe(0)
    expect(sample.bottom.value.w).toBeCloseTo(-25.34 + 38.5 * 0.346, 4)
  })
})

it('follows the matchbox axis, leaving the cover and sideways strokes for rotation', () => {
  const object = new Group()
  const box = new Hand({ item: { id: 'campfire', day: '2027-01-01' }, object } as Exhibit)
  box.camera.position.z = 200
  box.camera.updateMatrixWorld()
  const top = new Vector2(250, 128)
  expect(box.matchGrip(top, 500, 500)).toBeUndefined()
  box.advance(performance.now() + 1000)
  expect(box.matchGrip(new Vector2(250, 250), 500, 500)).toBeUndefined()
  const grip = box.matchGrip(top, 500, 500)!
  expect(grip.drag(new Vector2(340, 128))).toBe(false)
  expect(grip.finish(false)).toBeUndefined()
  expect(grip.drag(new Vector2(250, 158))).toBe(true)
  expect(grip.finish(false)).toBe(false)
  expect(grip.drag(new Vector2(250, 229))).toBe(true)
  expect(grip.finish(false)).toBe(true)
  expect(grip.finish(true)).toBe(false)
  box.trigger(true)
  box.advance(performance.now() + 2000)
  object.rotation.z = Math.PI / 2
  object.updateMatrixWorld()
  const rotated = box.matchGrip(new Vector2(362, 250), 500, 500)!
  expect(rotated.drag(new Vector2(362, 344))).toBe(false)
  expect(rotated.drag(new Vector2(252, 250))).toBe(true)
  expect(rotated.finish(false)).toBe(false)
  expect(rotated.finish(true)).toBe(true)
})

it('allows the filament and the fork to vibrate, decay and stop', () => {
  for (const [id, hz] of [
    ['power-grid', 26.7],
    ['ear', 22.4],
  ] as const) {
    const t = Math.PI / (2 * hz)
    expect(resonance(id, t, 0)).toBeGreaterThan(0.7)
    expect(resonance(id, 3 * t, 0)).toBeLessThan(0)
    expect(resonance(id, 5 * t, 0)).toBeLessThan(resonance(id, t, 0))
    expect(resonance(id, 4, 0)).toBe(0)
  }
})
