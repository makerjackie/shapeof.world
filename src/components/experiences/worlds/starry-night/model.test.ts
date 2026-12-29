import { describe, expect, it } from 'vitest'
import { AWAY, HandField, LIGHTS, SKY, STEPS, TALL, WHIRL, chapterOf, flight, frameFor, place, readPlace, relief, turned } from './model'

describe('the way through', () => {
  it('opens old and unknown links at the beginning', () => {
    expect(readPlace({})).toEqual({ step: 'sky', done: false })
    expect(readPlace({ step: 'village', p: '3' })).toEqual({ step: 'sky', done: false })
    expect(readPlace({ step: 'flat', level: '1' })).toEqual({ step: 'flat', done: true })
    expect(readPlace({ step: 'fly', level: '1' })).toEqual({ step: 'fly', done: false })
    expect(STEPS.every(step => chapterOf[step])).toBe(true)
  })
})

describe('the first view', () => {
  it('is the painting itself, whatever depth things are given', () => {
    for (const [x, y, z] of [[0.1, 0.2, 0.8], [0.9, 0.6, 0.3], [WHIRL[0], WHIRL[1], -0.4]]) {
      const [px, py, pz] = place(x, y, z), k = AWAY / (AWAY - pz)
      expect(px * k + 0.5).toBeCloseTo(x, 9)
      expect(TALL / 2 - py * k).toBeCloseTo(y, 9)
    }
  })
  it('holds both whirls and the moon on a wide screen and on a phone', () => {
    const moon = LIGHTS.at(-1)!
    for (const [w, h] of [[1440, 900], [1920, 1080], [390, 844], [360, 640], [844, 390]]) {
      const f = frameFor(w, h, 'sky'), high = f.half * h / w
      expect(f.x - f.half).toBeLessThan(WHIRL[0] - 0.03)
      expect(f.x + f.half).toBeGreaterThan(moon[0])
      expect(f.y - high).toBeGreaterThanOrEqual(0)
      expect(f.y + high).toBeGreaterThan(WHIRL[1])
    }
  })
  it('shows the whole canvas at the end, clear of the edges', () => {
    for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [667, 375]]) {
      const f = frameFor(w, h, 'whole'), high = f.half * h / w
      expect(f.x + f.half).toBeGreaterThan(1); expect(f.x - f.half).toBeLessThan(0)
      expect(f.y - high).toBeLessThan(0); expect(f.y + high).toBeGreaterThan(TALL)
    }
  })
})

describe('the flight in', () => {
  it('starts in front of the canvas, ends in the whirl, and never turns away from the sky', () => {
    expect(flight(0)).toMatchObject({ eye: [0, 0, AWAY], pitch: 0, yaw: 0, roll: 0, wide: 0 })
    const goal = place(WHIRL[0], WHIRL[1], -0.4)
    for (let u = 0, last = AWAY + 1; u <= 1.0001; u += 0.01) {
      const at = flight(u)
      expect(at.eye[2]).toBeLessThanOrEqual(last + 1e-9); last = at.eye[2]
      expect(Math.abs(at.yaw)).toBeLessThan(0.4); expect(Math.abs(at.pitch)).toBeLessThan(0.7)
    }
    const end = flight(1)
    expect(Math.hypot(end.eye[0] - goal[0], end.eye[1] - goal[1])).toBeLessThan(0.05)
    expect(relief(WHIRL[0], WHIRL[1])).toBeLessThan(-0.3)
  })
  it('passes to the right of the cypress and above the ground', () => {
    for (let u = 0; u <= 1; u += 0.005) {
      const [x, y, z] = flight(u).eye
      if (Math.abs(z - 0.8) < 0.05) expect(x).toBeGreaterThan(place(900 / 1920, 0.7, 0.8)[0] + 0.02)
      if (z > 0.1 && z < 0.75) expect(y).toBeGreaterThan(place(0.5, (750 + 770 * (z - 0.1) / 0.65) / 1920, z)[1] + 0.02)
    }
  })
})

describe('the hand', () => {
  const at = (field: HandField, x: number, y: number) => Math.floor(y * field.cols) * field.cols + Math.floor(x * field.cols)
  it('turns the strokes it goes over towards itself, and nothing far away', () => {
    const field = new HandField()
    for (let i = 0; i < 20; i++) field.push(0.3 + i * 0.02, 0.3, 0.32 + i * 0.02, 0.3)
    const under = at(field, 0.5, 0.3)
    expect(field.w[under]).toBeGreaterThan(0.95)
    expect(field.x[under]).toBeGreaterThan(0.99)
    expect(field.w[at(field, 0.5, 0.55)]).toBe(0)
    expect(field.rows / field.cols).toBeCloseTo(SKY, 1)
  })
  it('gives the sky back in a few seconds once it lets go', () => {
    const field = new HandField()
    field.push(0.4, 0.3, 0.6, 0.3)
    let left = 1, held = 1
    const other = new HandField(); other.push(0.4, 0.3, 0.6, 0.3)
    for (let i = 0; i < 180; i++) { left = field.settle(1 / 60, false); held = other.settle(1 / 60, true) }
    expect(left).toBeGreaterThan(0.2); expect(left).toBeLessThan(0.6); expect(held).toBeGreaterThan(left)
    for (let i = 0; i < 200; i++) left = field.settle(1 / 60, false)
    expect(left).toBe(0)
  })
  it('turns round the shorter way and leaves his direction alone when nothing is left', () => {
    expect(turned([1, 0], [0, 1], 0)).toEqual([1, 0])
    const full = turned([1, 0], [0, 1], 1), half = turned([1, 0], [0, 1], 0.5)
    expect(full[0]).toBeCloseTo(0, 9); expect(full[1]).toBeCloseTo(1, 9)
    expect(half[0]).toBeCloseTo(Math.SQRT1_2, 9); expect(half[1]).toBeCloseTo(Math.SQRT1_2, 9)
  })
})
