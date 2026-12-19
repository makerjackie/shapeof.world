import { describe, expect, it } from 'vitest'
import { DEG, type Vec3 } from './math'
import { convertDirection, relativePlacement } from './relative'
import { createSpikeGraph } from './spike-graph'
import { enuFromElevationAzimuth, SUBSOLAR, SUN_AZIMUTH_DEG, SUN_ELEVATION_DEG, SUN_ENU, SUN_SITE, sunDirectionIn } from './sun'

const dot = (a: Readonly<Vec3>, b: Readonly<Vec3>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: Vec3): Vec3 => {
  const n = Math.hypot(...v)
  return [v[0] / n, v[1] / n, v[2] / n]
}

describe('the one Sun', () => {
  it('the ENU vector, the elevation/azimuth and the subsolar point agree', () => {
    expect(Math.hypot(...SUN_ENU)).toBeCloseTo(1, 3)
    const fromAngles = enuFromElevationAzimuth(SUN_ELEVATION_DEG, SUN_AZIMUTH_DEG)
    for (let i = 0; i < 3; i++) expect(Math.abs(fromAngles[i] - SUN_ENU[i])).toBeLessThan(1.5e-3)
    // Sun direction (Earth-fixed) dotted with the site's East, North, Up.
    const sd = SUBSOLAR.latDeg * DEG
    const sl = SUBSOLAR.lonDeg * DEG
    const s: Vec3 = [Math.cos(sd) * Math.cos(sl), Math.cos(sd) * Math.sin(sl), Math.sin(sd)]
    const p = SUN_SITE.latDeg * DEG
    const l = SUN_SITE.lonDeg * DEG
    const east: Vec3 = [-Math.sin(l), Math.cos(l), 0]
    const north: Vec3 = [-Math.sin(p) * Math.cos(l), -Math.sin(p) * Math.sin(l), Math.cos(p)]
    const up: Vec3 = [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
    expect(Math.abs(dot(s, east) - SUN_ENU[0])).toBeLessThan(1.5e-3)
    expect(Math.abs(dot(s, north) - SUN_ENU[1])).toBeLessThan(1.5e-3)
    expect(Math.abs(dot(s, up) - SUN_ENU[2])).toBeLessThan(1.5e-3)
  })

  it('the scale graph puts the Sun node where sun.ts says (Earth pose solved from the subsolar point)', () => {
    const g = createSpikeGraph()
    const toSun = unit(relativePlacement(g, 'ground', 'sun').posM)
    expect(Math.acos(Math.min(1, dot(toSun, SUN_ENU))) / DEG).toBeLessThan(0.1)
    // The person and the hand see the same Sun (frames are only rotated/offset by metres).
    for (const id of ['person', 'hand', 'skin']) {
      const fromGraph = unit(relativePlacement(g, id, 'sun').posM)
      expect(Math.acos(Math.min(1, dot(fromGraph, sunDirectionIn(g, id)))) / DEG).toBeLessThan(0.1)
    }
    // Day side: the site faces the Sun; the antipode does not.
    expect(dot(convertDirection(g, [0, 0, 1], 'ground', 'earth'), unit(relativePlacement(g, 'earth', 'sun').posM))).toBeGreaterThan(0.7)
  })

  it('a 1 m pole casts its shadow 0.43 m west and 0.82 m north', () => {
    const tip = [-SUN_ENU[0] / SUN_ENU[2], -SUN_ENU[1] / SUN_ENU[2]]
    expect(tip[0]).toBeCloseTo(-0.434, 2)
    expect(tip[1]).toBeCloseTo(0.816, 2)
  })
})
