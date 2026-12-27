import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { advance, enter, publish, queueAt, restore, sequence, simulate, stations, workload } from './model'
import { project, rampFilter, reconstruct } from './tomography'

describe('an hour of outpatient arrivals', () => {
  it('conserves case mix, first-come order and occupancy under every control setting', () => {
    for (let n = 24; n <= 132; n += 6) for (let busy = 0; busy <= 65; busy += 5) {
      const { rows, end } = simulate(n, busy)
      const load = workload(n, busy)
      expect(load.samples).toBe(rows.analysis.visits.length)
      expect(load.scans).toBe(rows.scanner.visits.length)
      expect(load.throughput).toBe(rows.analysis.capacity)
      expect(load.minutes / load.available).toBeCloseTo(load.scans / rows.scanner.capacity, 6)
      expect(rows.desk.visits.length).toBe(n)
      expect(rows.analysis.peak).toBeLessThanOrEqual(32)
      expect(rows.scanner.peak).toBeLessThanOrEqual(18)
      expect(rows.dispense.peak).toBeLessThanOrEqual(6)
      expect(rows.desk.peak).toBeLessThanOrEqual(4)
      expect(rows.analysis.visits.length).toBe(n / 2)
      expect(rows.scanner.visits.length).toBe(n / 6)
      expect(rows.dispense.visits.length).toBe(n / 2)
      expect(new Set([...rows.analysis.visits, ...rows.scanner.visits].map(v => v.id)).size).toBe(n * 2 / 3)
      for (const name of stations) {
        const row = rows[name]
        const free = [0, 0]
        let ok = true, previous = 0
        for (const v of row.visits) {
          if (v.start < previous || v.ready > v.start || v.end <= v.start || free[v.server] > v.start) ok = false
          previous = v.start; free[v.server] = v.end
        }
        expect(ok).toBe(true)
        expect(queueAt(row, end)).toBe(0)
        expect(row.peak).toBe(Math.max(...row.visits.map(v => queueAt(row, v.ready))))
      }
    }
  })
  it('keeps the chosen cohort and booked share while comparing two stations', () => {
    const chosen = { ...enter('load'), arrivals: 126, booked: 25 }
    const booked = advance(chosen, 'capacity')
    expect([booked.arrivals, booked.booked]).toEqual([126, 25])
    expect(advance(booked, 'load').arrivals).toBe(126)
    expect(advance({ ...enter('load'), arrivals: 60 }, 'capacity', true).arrivals).toBe(96)
    expect(advance(chosen, 'load')).toEqual(enter('load', 1))
  })
  it('moves the constraint while keeping demand, lab processing and baseline comparable', () => {
    const standard = simulate(48, 0), peak = simulate(96, 0), scarce = simulate(96, 55)
    expect(peak.worst).toBe('analysis')
    expect(peak.rows.analysis.mean).toBeGreaterThan(standard.rows.analysis.mean + 5)
    expect(scarce.worst).toBe('scanner')
    expect(scarce.rows.analysis.visits).toEqual(peak.rows.analysis.visits)
    expect(scarce.rows.scanner.capacity).toBeCloseTo(6.75)
    const work = workload(96, 55)
    expect(work.available).toBeCloseTo(27)
    expect(work.minutes).toBe(64)
    expect(restore({ step: 'load', booked: '56' }).booked).toBe(55)
    expect(simulate(96, 0)).toEqual(peak)
  })
})
describe('shared experiments', () => {
  it('restores the same position inside a paused scene, including a manual orbit', () => {
    for (const key of sequence) {
      const state = enter(key)
      state.running = false
      state.camera = { yaw: 1.78, pitch: -.2, zoom: 1.2, panX: .1, panY: 0 }
      if (key === 'fork') state.focus = 'pod'
      if (key === 'stack') state.layer = .42
      if (key === 'capacity') state.booked = 45
      const packed = encodeShareState(publish(state))
      expect(packed.length).toBeGreaterThan(0)
      const restored = restore(decodeShareState(packed))
      // The shared URL format rounds floating point parameters to five decimals.
      expect(restored.p).toBeCloseTo(state.p, 5)
      expect(Math.round(restored.p * 179)).toBe(Math.round(state.p * 179))
      expect({ ...restored, p: state.p }).toEqual(state)
    }
  })
  it('validates play state from a shared link and stops at the end', () => {
    expect(restore({ step: 'lab', play: '0' }).running).toBe(false)
    expect(restore({ step: 'lab', play: 'true', p: '.5' }).running).toBe(true)
    expect(restore({ step: 'lab', play: '1', p: '1' }).running).toBe(false)
    expect(restore({ step: 'ct', play: '1' }).running).toBe(false)
  })
  it('bounds hostile or malformed values', () => {
    const s = restore({ step: 'x', yaw: 'Infinity', z: '400', booked: '-20', rate: '200', focus: 'x', zoom: '-1' })
    expect([s.step, s.camera.yaw, s.layer, s.booked, s.arrivals, s.focus, s.camera.zoom]).toEqual(['hospital', 0, 1, 0, 132, 'both', .22])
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
