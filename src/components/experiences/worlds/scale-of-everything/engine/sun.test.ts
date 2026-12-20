/**
 * One sun (hub decision 1): the Sun direction read back through the scale graph equals the
 * hub's numbers, and the geometry the cosmic levels are built on (where the fixed view axis
 * points among the stars) is computed here, not assumed.
 */
import { describe, expect, it } from 'vitest'
import { cameraAt } from './camera'
import { earthBaryLongitude, moonGeocentric, planetHeliocentric } from './ephemeris'
import { DEG, length3, type Vec3 } from './math'
import { convertDirection, convertPoint, relativePlacement } from './relative'
import { buildFrame } from './frame'
import { AU_M, createSpikeGraph, earthAtEpoch, SPIKE_FOV_Y, SPIKE_VIEW_FRAME } from './spike-graph'
import { EPOCH_JD, SUN_AZIMUTH_DEG, SUN_ELEVATION_DEG, SUN_ENU, sunDirectionIn } from './sun'
import { nodeTransform } from './relative'
import { validateScaleGraph } from './scale-graph'

const graph = createSpikeGraph()
const unit = (v: Vec3): Vec3 => {
  const n = length3(v)
  return [v[0] / n, v[1] / n, v[2] / n]
}

describe('one sun', () => {
  it('the epoch is 2026-10-15 02:30 UTC', () => {
    expect(EPOCH_JD).toBeCloseTo(2461328.604167, 5)
  })

  it('SUN_ENU matches the stated elevation and azimuth', () => {
    expect(Math.asin(SUN_ENU[2]) / DEG).toBeCloseTo(SUN_ELEVATION_DEG, 1)
    const az = (Math.atan2(SUN_ENU[0], SUN_ENU[1]) / DEG + 360) % 360
    expect(az).toBeCloseTo(SUN_AZIMUTH_DEG, 0)
  })

  it('the Sun seen through the graph from the field is the hub direction (≤ 1e-3)', () => {
    // Direction from the ground origin to the Sun's centre, in ground (ENU) axes.
    const toSun = unit(relativePlacement(graph, 'ground', 'sun').posM)
    const err = Math.hypot(toSun[0] - SUN_ENU[0], toSun[1] - SUN_ENU[1], toSun[2] - SUN_ENU[2])
    console.log(`sun via graph (ENU): ${toSun.map((v) => v.toFixed(4)).join(', ')}; error ${err.toExponential(2)}`)
    expect(err).toBeLessThan(1e-3)
    const viaHelper = sunDirectionIn(graph, 'ground')
    expect(Math.hypot(viaHelper[0] - SUN_ENU[0], viaHelper[1] - SUN_ENU[1], viaHelper[2] - SUN_ENU[2])).toBeLessThan(1e-4)
  })

  it('the Earth solve agrees with the planetary ephemeris (≤ 1°)', () => {
    const solved = earthAtEpoch().longitude
    const eph = earthBaryLongitude(EPOCH_JD)
    const d = Math.abs(((solved - eph + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) / DEG
    console.log(`Earth heliocentric longitude: solved ${(solved / DEG).toFixed(2)}°, ephemeris ${(eph / DEG).toFixed(2)}°`)
    expect(d).toBeLessThan(1)
  })

  it('the Moon is a waxing crescent ~60° east of the Sun at its true distance', () => {
    const m = moonGeocentric(EPOCH_JD)
    const r = length3(m)
    expect(r).toBeGreaterThan(3.56e8)
    expect(r).toBeLessThan(4.07e8)
    const moonInGround = unit(relativePlacement(graph, 'ground', 'moon').posM)
    const elong = Math.acos(moonInGround[0] * SUN_ENU[0] + moonInGround[1] * SUN_ENU[1] + moonInGround[2] * SUN_ENU[2]) / DEG
    console.log(`Moon: ${(r / 1e3).toFixed(0)} km, elongation ${elong.toFixed(1)}°, ENU ${moonInGround.map((v) => v.toFixed(3)).join(', ')}`)
    expect(elong).toBeGreaterThan(40)
    expect(elong).toBeLessThan(80)
  })

  it('reports where the fixed view axis points (galactic and ecliptic latitude) and when the Sun enters the frame', () => {
    // The camera looks down the ground frame's −z: the eye sits on the zenith side.
    const zenGal = unit(convertDirection(graph, [0, 0, 1], 'ground', 'milky-way'))
    const zenEcl = unit(convertDirection(graph, [0, 0, 1], 'ground', 'heliosphere'))
    const bGal = Math.asin(zenGal[2]) / DEG
    const bEcl = Math.asin(zenEcl[2]) / DEG
    console.log(`zenith: galactic latitude ${bGal.toFixed(2)}°, ecliptic latitude ${bEcl.toFixed(2)}°`)
    expect(bGal).toBeGreaterThan(70) // near the north galactic pole: the disc is seen nearly face-on
    const vp = { width: 1920, height: 1080, fovY: SPIKE_FOV_Y }
    let enters = NaN
    for (let s = 8; s <= 14; s += 0.01) {
      const f = buildFrame(graph, cameraAt(graph, s), vp, { viewFrame: SPIKE_VIEW_FRAME })
      const t = nodeTransform(graph, f.view, 'sun').t
      if (t[2] < 0) {
        const x = (-t[0] / t[2]) * (vp.height / 2 / Math.tan(SPIKE_FOV_Y / 2))
        const y = (-t[1] / t[2]) * (vp.height / 2 / Math.tan(SPIKE_FOV_Y / 2))
        if (Math.abs(x) < vp.width / 2 && Math.abs(y) < vp.height / 2) {
          enters = s
          break
        }
      }
    }
    console.log(`the Sun enters the 1920×1080 frame at s ≈ ${enters.toFixed(2)}`)
    expect(enters).toBeGreaterThan(10)
  })

  it('planet positions are on their orbits (sanity)', () => {
    for (const [id, a] of [['mercury', 0.387], ['venus', 0.723], ['mars', 1.524], ['jupiter', 5.2], ['saturn', 9.54], ['uranus', 19.2], ['neptune', 30.07]] as const) {
      const r = length3(planetHeliocentric(id, EPOCH_JD)) / AU_M
      expect(r / a).toBeGreaterThan(0.75)
      expect(r / a).toBeLessThan(1.25)
    }
  })

  it('the graph with the (optional) Milky Way focus window is valid', () => {
    const panned = createSpikeGraph({ panToCentres: true })
    expect(validateScaleGraph(panned)).toEqual([])
    // At s = 21.3 the Galactic Centre is the frame centre.
    const f = buildFrame(panned, cameraAt(panned, 21.3), { width: 1920, height: 1080, fovY: SPIKE_FOV_Y }, { viewFrame: SPIKE_VIEW_FRAME })
    const gc = convertPoint(panned, [0, 0, 0], 'milky-way', f.view.anchor)
    expect(Number.isFinite(gc[0])).toBe(true)
    const t = nodeTransform(panned, f.view, 'milky-way').t
    expect(Math.hypot(t[0], t[1]) / -t[2]).toBeLessThan(1e-9)
  })

  it('by default the frame stays on HOME at the Milky Way scale', () => {
    const f = buildFrame(graph, cameraAt(graph, 21.3), { width: 1920, height: 1080, fovY: SPIKE_FOV_Y }, { viewFrame: SPIKE_VIEW_FRAME })
    const t = nodeTransform(graph, f.view, 'earth').t
    expect(Math.hypot(t[0], t[1]) / -t[2]).toBeLessThan(1e-9)
  })
})
