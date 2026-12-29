import { describe, expect, it } from 'vitest'
import { START_SUN } from './observation'
import {
  angleFromAntisolarDeg, buildCamera, CURTAIN_HALF_WIDTH_M, CURTAIN_X_M, EYE_HEIGHT_M,
  dot, headShadowPoint, normalize, sub, type Vec3,
} from './rainbow-scene'
import { readStep, readWalk, walkRays } from './walk'

const screens = [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375]]
const home: Vec3 = [0, EYE_HEIGHT_M, 0]

describe('the walk at the end of the rainbow', () => {
  it('opens all old stops, including links made before the window became a detour', () => {
    const oldStops = ['bows', 'once', 'angle', 'twice', 'paint', 'gap', 'sun', 'aim', 'mist', 'walk']
    for (const step of oldStops) expect(readStep({ step })).toBe(step)
    expect(readStep({ sun: '22' })).toBe('aim')
    expect(readStep({ step: 'bows', sun: '0' })).toBe('aim')
    expect(readStep({ step: 'sun', sun: '22' })).toBe('sun')
    expect(readStep({ step: '?', sun: 'bad' })).toBe('bows')
    expect(readWalk({ step: 'walk' })).toEqual({ forward: 0, right: 0, full: false, eye: false })
    expect(readWalk({ forward: '8', right: '-8', full: '1' })).toEqual({ forward: 8, right: -8, full: true, eye: false })
    expect(readWalk({ forward: '999', right: '-500', eye: '1' })).toEqual({ forward: 80, right: -150, full: false, eye: true })
  })

  it('keeps the old drop fixed and lights a lower one at the same angle after eight metres', () => {
    const before = walkRays(home, START_SUN)
    expect(before).toHaveLength(1)
    const after = walkRays([8, EYE_HEIGHT_M, 0], START_SUN)
    expect(after).toHaveLength(2)
    expect(after[1]).toEqual(before[0])
    expect(after[1].drop[1] - after[0].drop[1]).toBeCloseTo(4.61, 2)
    for (const { eye, drop } of after) {
      expect(drop[0]).toBe(CURTAIN_X_M)
      expect(angleFromAntisolarDeg(drop, eye, START_SUN)).toBeCloseTo(41.955, 3)
    }
    expect(walkRays(home, START_SUN)).toEqual(before)
  })

  it('also follows lateral steps and stops drawing where there is no rain', () => {
    expect(walkRays([0, EYE_HEIGHT_M, -8], START_SUN).map(r => r.drop[2])).toEqual([-8, 0])
    expect(walkRays([-8, EYE_HEIGHT_M, 0], START_SUN)[0].drop[1]).toBeGreaterThan(walkRays(home, START_SUN)[0].drop[1])
    expect(walkRays([CURTAIN_X_M + 4, EYE_HEIGHT_M, 0], START_SUN)).toHaveLength(0)
    expect(walkRays([0, EYE_HEIGHT_M, CURTAIN_HALF_WIDTH_M + 2], START_SUN)).toHaveLength(0)
  })

  it('separates the two rays after a sideways step without changing the projected sightline', () => {
    for (const [width, height] of screens) for (const side of [-8, 8]) {
      const eye: Vec3 = [0, EYE_HEIGHT_M, side]
      const camera = buildCamera({ eye, sunElevationDeg: START_SUN, orbit: 0, profile: true, width, height })
      const [now, before] = walkRays(eye, START_SUN)
      const [x, y] = camera.project(eye)!, [dx, dy] = camera.project(now.drop)!
      const [ox, oy] = camera.project(before.drop)!
      const separation = Math.abs((ox - x) * (dy - y) - (oy - y) * (dx - x)) / Math.hypot(dx - x, dy - y)
      expect(separation).toBeGreaterThan(5)
      expect(dot(camera.ray(ox, oy), normalize(sub(before.drop, camera.position)))).toBeCloseTo(1, 10)
    }
  })

  it('keeps both drops in the picture and preserves the physical angle on screen', () => {
    const eye: Vec3 = [8, EYE_HEIGHT_M, 0]
    for (const [width, height] of screens) {
      const camera = buildCamera({ eye, sunElevationDeg: START_SUN, orbit: 0, profile: true, width, height })
      for (const ray of walkRays(eye, START_SUN)) {
        const [x, y] = camera.project(ray.eye)!, [dx, dy] = camera.project(ray.drop)!
        const [hx, hy] = camera.project(headShadowPoint(ray.eye, START_SUN))!
        expect(x).toBeGreaterThan(16)
        expect(dx).toBeLessThan(width - 16)
        expect(dy).toBeGreaterThan(60)
        expect(y).toBeLessThan(height - 126)
        const angle = Math.atan2(hy - y, hx - x) - Math.atan2(dy - y, dx - x)
        expect(angle * 180 / Math.PI).toBeCloseTo(41.955, 3)
      }
    }
  })
})
