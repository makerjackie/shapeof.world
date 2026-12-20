import { describe, expect, it } from 'vitest'
import { GLINT, GLINT_PATH, GLINT_T0, glintAt, LENS, pathAt, pathLength, POOL } from './look'
import { coverFov, OPENING_MOVE, OPENING_SHOT, POSES, poseFor, SHOTS, ZOOM } from './shots'
import manifest from './data/manifest.json'

describe('the opening is the corner of the die', () => {
  it('opens on the corner shot, with a short move onto its own pose and the poster as its first frame', () => {
    expect(OPENING_SHOT).toBe('corner')
    expect(SHOTS).toContain(OPENING_SHOT)
    // A move the eye can follow, then the camera stands still: a few degrees, a few percent.
    expect(OPENING_MOVE.seconds).toBeGreaterThanOrEqual(6)
    expect(OPENING_MOVE.seconds).toBeLessThanOrEqual(8)
    expect(Math.abs(OPENING_MOVE.azimuth)).toBeLessThanOrEqual(15)
    expect(Math.abs(OPENING_MOVE.elevation)).toBeLessThanOrEqual(5)
    expect(Math.abs(OPENING_MOVE.zoom)).toBeLessThanOrEqual(0.15)
    // The opening keeps its framing at any aspect (the poster is cropped like the live view).
    expect(poseFor(OPENING_SHOT, 1.1)).toBe(POSES[OPENING_SHOT])
    expect(coverFov(30, 1.6)).toBeCloseTo(30, 6)
    expect(coverFov(30, 2.4)).toBeLessThan(30)
  })
  it('lets the camera stand still once it has arrived (no idle drift in any shot)', () => {
    for (const shot of SHOTS) expect(POSES[shot].swing).toBe(0)
  })
  it('ends the push at the cells instead of crawling on into the posts', () => {
    expect(ZOOM.cells[0]).toBeGreaterThanOrEqual(0.75)
    // Out at the whole die the camera does not back away until the die is a speck.
    expect(ZOOM.die[1]).toBeLessThanOrEqual(1.2)
  })
})

describe('the glint along the power ring', () => {
  const [x0, y0, x1, y1] = [manifest.files.corner.windowUm[0], manifest.files.corner.windowUm[1], manifest.files.corner.windowUm[2], manifest.files.corner.windowUm[3]]
  it('stays on the ring inside the corner window, round its 45° chamfer', () => {
    for (const [x, y] of GLINT_PATH) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(x1 - x0)
      expect(y).toBeLessThanOrEqual(y1 - y0)
    }
    // The chamfer: one leg of the path at 45°.
    const legs = GLINT_PATH.slice(1).map(([x, y], i) => Math.atan2(y - GLINT_PATH[i][1], x - GLINT_PATH[i][0]) * 180 / Math.PI)
    expect(legs.some((a) => Math.abs(a - 45) < 1)).toBe(true)
    expect(pathAt(GLINT_PATH, 0)).toEqual(GLINT_PATH[0])
    expect(pathAt(GLINT_PATH, 1)).toEqual(GLINT_PATH[GLINT_PATH.length - 1])
    const mid = pathAt(GLINT_PATH, 0.5)
    expect(mid[0]).toBeGreaterThan(GLINT_PATH[0][0])
    expect(pathLength(GLINT_PATH)).toBeGreaterThan(200)
  })
  it('swings there and back without jumps, and is already on screen in the first frame', () => {
    let last = glintAt(0).s
    for (let t = 0.05; t < GLINT.period * 2; t += 0.05) {
      const { s } = glintAt(t)
      expect(s).toBeGreaterThanOrEqual(0)
      expect(s).toBeLessThanOrEqual(1)
      expect(Math.abs(s - last)).toBeLessThan(0.02)
      last = s
    }
    const first = glintAt(GLINT_T0)
    expect(first.power).toBeGreaterThan(0.5)
    expect(first.s).toBeGreaterThan(0.2)
  })
})

describe('lens and light per shot', () => {
  it('keeps the depth of field restrained and the pool of light on the subject', () => {
    for (const shot of SHOTS) {
      expect(LENS[shot].aperture).toBeGreaterThanOrEqual(0)
      expect(LENS[shot].aperture).toBeLessThanOrEqual(0.03)
      expect(POOL[shot].dim).toBeLessThanOrEqual(0.7)
      expect(POOL[shot].r1).toBeGreaterThan(POOL[shot].r0)
    }
  })
})
