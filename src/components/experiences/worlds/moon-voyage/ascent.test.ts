import { describe, expect, it } from 'vitest'
import { ascentAt, centreStop, deploymentAt, engineStarts, firstSplit, ignition, insertion, outerStop, padDrift, padHeight, padSpeed, release, ringDrop, secondBurn, secondSplit, secondStop, thirdBurn, thirdStop, thrustAt, towerDrop } from './ascent'
import { chapterAt, clockAt, flightAt, h, LANDED, legacyRide, massAt, rideSeconds, weights } from './mission'

const clock = (seconds: number) => clockAt(seconds / rideSeconds)

describe('Saturn V on the launcher', () => {
  it('starts the centre, then opposed pairs, before releasing the vehicle', () => {
    const power = (at: number) => ([0, 1, 2] as const).map(i => thrustAt(at, i))
    expect(power(ignition)).toEqual([0, 0, 0])
    expect(power(engineStarts[1])[0]).toBeGreaterThan(0)
    expect(power(engineStarts[1]).slice(1)).toEqual([0, 0])
    expect(power(engineStarts[2])[1]).toBeGreaterThan(0)
    expect(power(engineStarts[2])[2]).toBe(0)
    expect(power(-1.6)).toEqual([1, 1, 1])
    expect(padHeight(release)).toBe(0)
    expect(padHeight(release + 1)).toBe(1)
    expect(power(centreStop + 1)).toEqual([0, 1, 1])
    expect(power(firstSplit)).toEqual([0, 0, 0])
  })
  it('gives each released ice flake the current vehicle velocity', () => {
    expect(padDrift(release)).toBeCloseTo(0)
    for (let i = 1; i < 150; i++) {
      const t = release + i / 10
      expect((padHeight(t + .001) - padHeight(t - .001)) / .002).toBeCloseTo(padSpeed(t), 6)
      expect(padDrift(t)).toBeLessThanOrEqual(padDrift(t - .1))
      expect(padDrift(t)).toBeGreaterThanOrEqual(-1.6)
    }
  })
  it('keeps the camera, clock and telemetry continuous at tower clearance', () => {
    expect(clock(24)).toBeCloseTo(15, 8)
    expect(flightAt(clock(24)).earth * 1000).toBeCloseTo(padHeight(15), 6)
    expect(ascentAt(15.0001).height).toBeCloseTo(ascentAt(15).height, 4)
    expect(ascentAt(15.0001).speed).toBeCloseTo(ascentAt(15).speed, 4)
    expect(clock(30)).toBeCloseTo(66.3, 6)
    expect(clock(32)).toBeCloseTo(83, 6)
    expect(flightAt(clock(30)).earth).toBeCloseTo(7.845, 2)
    expect(flightAt(clock(32)).earth).toBeCloseTo(13.568, 2)
    expect(clock(37)).toBeCloseTo(centreStop, 6)
  })
  it('climbs to orbit without reversing between unevenly spaced fixes', () => {
    let lowHeight = 0, lowSpeed = 0
    let prev = ascentAt(0)
    for (let k = 1; k < 7000; k++) {
      const next = ascentAt(k / 10)
      lowHeight = Math.min(lowHeight, next.height - prev.height)
      lowSpeed = Math.min(lowSpeed, next.speed - prev.speed)
      prev = next
    }
    expect(lowHeight).toBeGreaterThanOrEqual(-1e-8)
    expect(lowSpeed).toBeGreaterThanOrEqual(-1e-8)
    expect(prev.height).toBeCloseTo(191.13, 2)
  })
})

describe('Separation and rendezvous at the displayed times', () => {
  it('opens a gap before the next burn and can be wound back in any order', () => {
    for (const [id, when] of [['first', firstSplit], ['ring', ringDrop], ['tower', towerDrop], ['second', secondSplit]] as const) {
      const once = deploymentAt(when + 1)
      expect(once[id]).toBeGreaterThan(0)
      expect(deploymentAt(when + 2)[id]).toBeGreaterThan(once[id])
      expect(deploymentAt(when)[id]).toBe(0)
      expect(deploymentAt(when - 1)[id]).toBe(0)
      expect(deploymentAt(when + 1)).toEqual(once)
    }
    expect(deploymentAt(secondBurn).first).toBeGreaterThan(6)
    expect(deploymentAt(thirdBurn).second).toBeGreaterThan(10)
    expect(deploymentAt(193).tower).toBe(0)
    expect(deploymentAt(199).second).toBe(0)
  })
  it('holds mass after cutoff and loses each piece only as it leaves', () => {
    for (const [stop, split, restart] of [[outerStop, firstSplit, secondBurn], [secondStop, secondSplit, thirdBurn]]) {
      expect(massAt(stop)).toEqual(massAt(split - 0.1))
      expect(massAt(split - 0.1)).toBeGreaterThan(massAt(split))
      expect(massAt(split)).toBeCloseTo(massAt(restart), 6)
      expect(massAt(restart + 0.5)).toBeLessThan(massAt(restart))
    }
    expect(massAt(ringDrop - 0.001) - massAt(ringDrop)).toBeCloseTo(weights.ring.all / 1000, 4)
    expect(massAt(towerDrop - 0.001) - massAt(towerDrop)).toBeCloseTo(weights.les.all / 1000, 4)
  })
  it('puts orbit insertion, docking, extraction, undocking and touchdown on the clock', () => {
    for (const [at, get] of [
      [42.8, firstSplit], [52.31, ringDrop], [57.90, towerDrop], [62.01, secondSplit],
      [75, thirdStop], [76, insertion], [85.6, h(2, 44, 16.2)], [96, h(2, 50, 3.03)], [97.5, h(3, 15, 23)], [106.7, h(3, 24, 3.7)],
      [107.01, h(4, 17, 3)], [134.3, h(75, 49, 50.37)], [142.65, h(75, 55, 47.9)], [150, h(100, 12)], [199.5, LANDED],
    ]) expect(clock(at), String(at)).toBeCloseTo(get, 2)
    expect(flightAt(clock(199.5)).moon).toBeCloseTo(0)
    expect(flightAt(clock(199.5)).speed).toBe(0)
  })
  it('uses the lunar insertion burn and the first elliptical orbit for the readout', () => {
    expect(flightAt(clock(134.3)).moon).toBeCloseTo(160.57, 1)
    expect(flightAt(clock(142.65)).moon).toBeCloseTo(111.31, 1)
    expect(flightAt(clock(142.65)).speed).toBeCloseTo(1.67, 2)
    expect(flightAt(clock(148)).moon).toBeGreaterThan(160)
    expect(flightAt(clock(148)).speed).toBeLessThan(1.67)
  })
  it('keeps links from the 190-second version in the right chapter', () => {
    expect(rideSeconds).toBe(307)
    for (const [time, id] of [[4, 'pad'], [25, 'stage'], [44, 'orbit'], [59, 'tli'], [90, 'coast'], [103, 'moon'], [169, 'land']] as const) {
      expect(chapterAt(legacyRide(time / 190)).chapter.id).toBe(id)
    }
    expect(chapterAt(legacyRide(1)).chapter.id).toBe('land')
    expect(legacyRide(1) * rideSeconds).toBeCloseTo(217, 2)
  })
})
