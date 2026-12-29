import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { enter, parts, publish, restore } from './model'
import { arriveAt, isOldLink, isRoom, roomStops, tour } from './stops'
import { nightStops } from './night/story'
import { project, rampFilter, reconstruct } from './tomography'

describe('links into a room', () => {
  it('restores the same position inside a paused scene, including a manual orbit', () => {
    for (const key of roomStops) {
      const state = enter(key)
      state.running = false
      state.camera = { yaw: 1.78, pitch: -.2, zoom: 1.2, panX: .1, panY: 0 }
      state.exhibit = parts[key][0]
      if (key === 'stack') state.layer = .42
      const packed = encodeShareState(publish(state))
      expect(packed.length).toBeGreaterThan(0)
      const link = decodeShareState(packed)
      expect(arriveAt(link.step)).toBe(key)
      const restored = restore(key, link)
      // The shared URL format rounds floating point parameters to five decimals.
      expect(restored.p).toBeCloseTo(state.p, 5)
      expect(Math.round(restored.p * 179)).toBe(Math.round(state.p * 179))
      expect({ ...restored, p: state.p }).toEqual(state)
    }
  })
  it('validates play state from a shared link and stops at the end', () => {
    expect(restore('lab', { play: '0' }).running).toBe(false)
    expect(restore('lab', { play: 'true', p: '.5' }).running).toBe(true)
    expect(restore('lab', { play: '1', p: '1' }).running).toBe(false)
    expect(restore('ct', { play: '1' }).running).toBe(false)
  })
  it('bounds hostile or malformed values, and never opens a part that is in another room', () => {
    const s = restore('stack', { yaw: 'Infinity', z: '400', zoom: '-1', item: 'pump' })
    expect([s.camera.yaw, s.layer, s.camera.zoom, s.exhibit]).toEqual([0, 1, .22, ''])
  })
})
describe('links shared before the hospital had one story', () => {
  it('still open somewhere, each at the nearest part of the night', () => {
    const old = ['hospital', 'identity', 'fork', 'lab', 'report', 'timeline', 'ct', 'projections', 'stack', 'pharmacy', 'supply', 'ward', 'theatre', 'load', 'capacity', 'network']
    const known: readonly string[] = [...nightStops, ...roomStops]
    for (const step of old) expect(known).toContain(arriveAt(step))
    expect(old.filter(isOldLink).map(arriveAt)).toEqual(['triage', 'exam', 'exam', 'morning', 'rooms', 'change', 'change', 'rooms'])
    expect(arriveAt('nowhere')).toBe('hospital')
    expect(arriveAt(undefined)).toBe('hospital')
  })
  it('keeps the scanner and what is made from it in one row', () => {
    expect(tour('stack')).toEqual(['ct', 'projections', 'stack'])
    expect(tour('ward')).toEqual(['ward'])
    expect(nightStops.some(isRoom)).toBe(false)
  })
})
describe('parallel-beam demonstration', () => {
  it('conserves integrated density at each angle and improves on sparse views', () => {
    const n = 64, phantom = new Float32Array(n ** 2)
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      phantom[y * n + x] = (Math.hypot(x - 19, y - 22) < 9 ? .9 : 0) + (Math.hypot(x - 37, y - 46) < 11 ? .4 : 0)
    }
    const sino = project(phantom, n, 128)
    const sum = (a: Float32Array) => a.reduce((total, v) => total + v, 0)
    for (let i = 0; i < sino.angles; i++) {
      expect(sum(sino.data.slice(i * sino.bins, (i + 1) * sino.bins))).toBeCloseTo(sum(phantom), 3)
    }
    const filter = rampFilter(sino)
    const error = (angles: number) => reconstruct(sino, filter, angles)
      .reduce((total, v, i) => total + (v - phantom[i]) ** 2 / phantom.length, 0)
    expect(error(128)).toBeLessThan(.006)
    expect(error(128)).toBeLessThan(.25 * error(8))
  })
})
