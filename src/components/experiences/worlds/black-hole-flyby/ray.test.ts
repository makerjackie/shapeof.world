import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { viewFrom } from './camera'
import { readJourney, scene, shareJourney } from './journey'
import { locate, pick, sampleSource } from './ray'
import { frameRing, ringPose } from './shots'
import { findSpots } from './trace'

describe('a fixed light source on the disc', () => {
  it('retraces the marked ray across desktop, portrait and landscape views', () => {
    for (const aspect of [1366 / 820, 390 / 844, 844 / 390]) {
      const pose = ringPose('near', aspect), source = sampleSource(pose.az * Math.PI / 180)
      let previous = 180
      for (const bend of [1, .75, .5, .25, 0]) {
        const view = viewFrom(pose, { shift: [0, aspect < .9 ? -.02 : .04], mass: bend ** 2 })
        const path = locate(view, aspect, source)!
        const hit = pick(view, aspect, path.image!)
        expect(typeof hit).toBe('object')
        if (typeof hit !== 'object') throw Error(hit)
        expect(hit.upper).toBe(true)
        expect(hit.r).toBeCloseTo(source.r, 1)
        expect(Math.cos(hit.phi - source.phi)).toBeCloseTo(1, 4)
        expect(path.offset).toBeLessThan(previous)
        expect(path.far).toBe(true)
        expect(path.section.at(-1)).toEqual({ x: -source.r, y: 0 })
        previous = path.offset
        if (bend === 1) expect(path.image!.y).toBeGreaterThan(path.straight!.y)
        if (!bend) {
          expect(path.offset).toBeCloseTo(0, 4)
          expect(path.image).toEqual(path.straight)
        }
      }
    }
  })

  it('keeps both endpoints accessible without moving the observer when a phone turns', () => {
    const source = sampleSource(11 * Math.PI / 180), readings: number[] = []
    for (const [width, height] of [[1366, 820], [390, 844], [844, 390], [320, 568], [568, 320], [375, 667], [1440, 540]]) {
      const { pose, shift } = frameRing('near', width, height)
      const path = locate(viewFrom(pose, { shift }), width / height, source)!
      const top = (1 - path.image!.y) * height / 2
      const flat = (1 - path.straight!.y) * height / 2
      expect(top).toBeGreaterThan(width < height ? 260 : 70)
      expect(flat).toBeLessThan(height - (height <= 510 ? 108 : 145))
      readings.push(path.offset)
    }
    expect(Math.max(...readings) - Math.min(...readings)).toBeLessThan(.001)
  })

  it('can turn the camera without moving the emitting region', () => {
    const aspect = 1.6, pose = ringPose('far', aspect), source = sampleSource(pose.az * Math.PI / 180)
    for (const az of [pose.az - 30, 0, pose.az + 90, pose.az + 178]) {
      const view = viewFrom({ ...pose, az, el: 25 })
      const path = locate(view, aspect, source)!
      const hit = pick(view, aspect, path.image!)
      if (typeof hit !== 'object') throw Error(hit)
      expect(hit.r).toBeCloseTo(source.r, 1)
      expect(Math.cos(hit.phi - source.phi)).toBeCloseTo(1, 4)
    }
  })

  it('distinguishes the underside from the shadow and removes its image at zero mass', () => {
    const aspect = 1.6, view = viewFrom(ringPose('far', aspect))
    const spots = findSpots(view, aspect)
    const hit = pick(view, aspect, spots.under!)
    if (typeof hit !== 'object') throw Error(hit)
    expect(hit.upper).toBe(false)
    const under = locate(view, aspect, hit)!
    expect(under.far).toBe(true)
    expect(under.image!.y).toBeCloseTo(spots.under!.y, 2)
    expect(locate({ ...view, mass: 0 }, aspect, hit)).toBeNull()
    expect(pick(view, aspect, { x: 0, y: 0 })).toBe('shadow')
    expect(pick(view, aspect, { x: .98, y: .99 })).toBe('sky')
  })

  it('only shares validated polar coordinates and the face in Ring', () => {
    const { wish, dials, position } = scene('faces', true)
    wish.source = { r: 4.72, phi: -1.23, upper: false }
    const wire = encodeShareState(shareJourney(wish, dials, position))
    expect(readJourney(decodeShareState(wire), false).wish.source).toEqual(wish.source)
    for (const r of [3.000001, 12.999999]) {
      wish.source = { ...wish.source, r }
      const rounded = encodeShareState(shareJourney(wish, dials, position))
      expect(readJourney(decodeShareState(rounded), false).wish.source?.r).toBeCloseTo(r, 4)
    }
    for (const value of [
      { mode: 'ring', srcR: '4.4', srcA: 'NaN' }, { mode: 'ring', srcR: '13', srcA: '0' },
      { mode: 'ring', srcR: '1', srcA: '0' }, { mode: 'ring', srcR: '4.8', srcA: '5' },
      { mode: 'ship', srcR: '4.8', srcA: '1' },
    ]) expect(readJourney(value, true).wish.source).toBeUndefined()
    expect(readJourney({ mode: 'ring', spot: 'far', tint: '1' }, false).wish.source).toBeUndefined()
  })
})
