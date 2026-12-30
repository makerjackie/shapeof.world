import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { Caucus, Followers } from './court'
import { THRESHOLDS } from './decision'
import { departure, EMPTY } from './flight'
import { dance, FIRST, shots, timing } from './model'
import { duration, forward, meeting, readView, share } from './progress'
import { flightPath, HOLLOW_Y, HOLLOW_Z, LANDED, vector } from './route'
import { capacity, HEIGHT, inside, LITRES, Walk } from './walk'

describe('a scout’s inspection', () => {
  it('steers to either side without crossing the ground, reversing or missing the entrance', () => {
    for (const steer of [-1, 0, 1]) {
      let before = flightPath(0, steer)
      let min = 10
      for (let i = 1; i <= 1180; i++) {
        const t = i / 100,
          p = flightPath(t, steer)
        expect(p.y).toBeGreaterThan(0.365)
        min = Math.min(min, p.y)
        expect(p.z).toBeLessThanOrEqual(before.z + 0.00001)
        expect(Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z)).toBeLessThan(0.066)
        if (p.z >= -24.3 && p.z <= -23.6) expect(p.x).toBeLessThan(-2.1)
        before = p
      }
      expect(min).toBeLessThan(0.5)
      expect(before.x).toBeCloseTo(0)
      expect(before.y).toBeCloseTo(HOLLOW_Y)
      expect(before.z - HOLLOW_Z).toBeCloseTo(0.102)
      expect(vector(LANDED, steer).wing).toBe(0)
    }
    expect(flightPath(4, 1).x - flightPath(4, -1).x).toBeGreaterThan(1)
  })
  it('integrates the hollow in litres and scales all three dimensions together', () => {
    expect(capacity(HEIGHT)).toBeCloseTo(40, 7)
    expect(capacity(HEIGHT / 2)).toBeCloseTo(LITRES / 8)
    const a = inside(1, -1),
      b = inside(1, 0.64)
    expect(a.x).toBeLessThan(b.x)
    expect(a.y).toBeGreaterThan(0)
    expect(inside(-3, 1).x).toBeGreaterThan(0.06)
  })
  it('remembers explored surface rather than counting visits to a pixel', () => {
    const w = new Walk()
    w.visit(0.383, 0.458)
    const amount = w.progress
    expect(amount).toBeGreaterThan(0.1)
    for (let i = 0; i < 200; i++) {
      w.visit(0.28, 0.517)
      w.visit(0.383, 0.458)
    }
    expect(w.progress).toBeCloseTo(amount)
    expect(w.trail.length).toBeLessThanOrEqual(192)
    expect(w.reveal).toBe(false)
    w.complete()
    expect(w.reveal).toBe(true)
    const s = new Walk()
    for (let i = 0; i <= 150; i++) s.demonstrate(i / 150)
    expect(s.reveal).toBe(true)
    expect(new Walk(s.trail, s.reveal).point.x).toBeCloseTo(s.point.x, 1)
  })
  it('guides the followers around the dancer and one another even in the tightest turns', () => {
    for (const metres of [100, 410, 820, 1310, 1700]) {
      const group = new Followers()
      let min = Infinity,
        gap = Infinity
      const end = timing(metres).circuit * 4
      for (let i = 0; i < end * 60; i++) {
        const t = i / 60
        const p = dance({ metres, bearing: 0.73 }, t)
        const crowd = group.track(p, t)
        for (let j = 0; j < crowd.length; j++) {
          const a = crowd[j]
          min = Math.min(min, Math.hypot(a.x - p.x, a.y - p.y))
          for (const b of crowd.slice(j + 1)) gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y))
        }
      }
      expect(min).toBeGreaterThan(9)
      expect(gap).toBeGreaterThan(8)
    }
  })
  it('keeps the dancer in the moving followers’ field of view', () => {
    const group = new Followers(),
      cycle = timing(FIRST.metres).circuit
    let attentive = 0,
      steps = 0
    for (let t = 0; t < cycle * 4; t += 1 / 60) {
      const p = dance(FIRST, t)
      const bees = group.track(p, t)
      expect(bees).toHaveLength(4)
      if (p.waggle < 0.5) continue
      steps++
      const listening = bees.filter((b) => {
        const headX = b.x + 6 * Math.sin(b.angle),
          headY = b.y + 6 * Math.cos(b.angle)
        return Math.hypot(headX - p.x, headY - p.y) < 11
      })
      if (listening.length >= 2) attentive++
    }
    expect(attentive / steps).toBeGreaterThan(0.8)
  })
})

describe('seven steps', () => {
  it('moves marked bees between the two sides over time after the openings change', () => {
    const group = new Caucus(0)
    const count = () => group.bees.filter((b) => b.paint === 1).length
    const original = count()
    expect(original).toBeGreaterThan(12)
    group.swap()
    expect(count()).toBe(original)
    group.advance(0.15)
    expect(count()).toBe(original)
    for (let i = 0; i < 60 * 7; i++) group.advance(1 / 60)
    expect(count()).toBeLessThan(6)
    group.swap()
    for (let i = 0; i < 45 * 7; i++) group.advance(1 / 45)
    expect(count()).toBeGreaterThan(14)
  })
  it('can advance each motion in stills all the way to its final state', () => {
    for (const need of THRESHOLDS)
      for (const shot of shots) {
        let t = 0
        const end = duration(shot, need)
        for (let k = 0; k < 7 && t < end; k++) {
          const next = forward(shot, need, t, true)
          expect(next).toBeGreaterThan(t)
          t = next
        }
        expect(t).toBe(end)
      }
  })
  it('shares a vote mid-change without jumping to the new majority', () => {
    const crowd = new Caucus(0)
    crowd.advance(2)
    crowd.swap()
    crowd.advance(0.73)
    const frame = { ...readView({ step: 'vote' }), votes: crowd.checkpoint(), better: crowd.better }
    const copy = readView(decodeShareState(encodeShareState(share(frame))))
    expect(copy.votes).toHaveLength(frame.votes.length)
    expect(copy.votes.length).toBeLessThanOrEqual(64)
    const resumed = new Caucus(copy.better, copy.votes)
    expect(resumed.support).toBeCloseTo(crowd.support, 3)
    expect(resumed.bees.map((b) => b.paint)).toEqual(crowd.bees.map((b) => b.paint))
    for (let i = 0; i < 300; i++) {
      crowd.advance(1 / 60)
      resumed.advance(1 / 60)
    }
    expect(resumed.support).toBeCloseTo(crowd.support, 3)
    expect(resumed.checkpoint()).toBe(crowd.checkpoint())
    // An out-of-range vote cannot create more bees than scouts.
    const invalid = frame.votes.replace(/^[^.]+/, 'zzzz')
    expect(new Caucus(1, invalid).support).toBe(new Caucus(1).support)
  })
  it('preserves the exact count when sharing at any arrival or departure', () => {
    for (const need of THRESHOLDS) {
      const shot = 'quorum'
      for (const { at, count } of meeting(need, 0).log) {
        const view = readView({ step: shot, need: String(need), time: String(at) })
        const reopened = readView(decodeShareState(encodeShareState(share(view))))
        expect(meeting(reopened.need, reopened.time).count).toBe(count)
      }
    }
  })
  it('signals only on return to the swarm, never at the tree', () => {
    for (const n of THRESHOLDS) {
      const { reached, returnHome } = meeting(n, 0)
      expect(meeting(n, reached - 0.01).count).toBe(n - 1)
      expect(meeting(n, reached).count).toBe(n)
      expect(meeting(n, reached).home).toBe(0)
      expect(meeting(n, returnHome).heat).toBe(0)
      expect(meeting(n, duration('quorum', n)).heat).toBe(1)
    }
  })
  it('ends on an empty bough and never leaves an unlit frame', () => {
    for (let t = 0; t <= EMPTY; t += 0.04) {
      const v = departure(t)
      expect(v.home + v.sky + v.entrance).toBeCloseTo(1)
      if (t >= 4.2) expect(v.workers).toBe(0)
    }
    expect(departure(0).workers).toBe(1)
    expect(departure(EMPTY)).toMatchObject({ home: 1, sky: 0, entrance: 0, workers: 0, flying: 0, petal: 1 })
  })
  it('validates each share field, including sparse wall segments and partial votes', () => {
    const scene = readView({
      step: 'vote', need: '5.0', best: '2', angle: '-999', metres: 'NaN',
      steer: '30', time: 'Infinity', wall: 'a', more: 'Dq', end: 'X'.repeat(66),
      inside: 'yes', votes: '1.2.3', seen: 'not-true',
    })
    expect(scene).toMatchObject({
      shot: 'vote', need: 25, better: 0, site: { bearing: -Math.PI, metres: FIRST.metres },
      steer: 1, time: 0, trail: 'Dq', revealed: false, shown: false, votes: '',
    })
    expect(readView({ step: 'flight', time: '99999' }).time).toBe(EMPTY)
    expect(readView({ step: 'scout', time: '-8', steer: '-2' })).toMatchObject({ time: 0, steer: -1 })
  })
  it('round-trips the state of every step and clamps invalid incoming links', () => {
    for (const shot of shots) {
      const view = readView({
        step: shot,
        need: '35',
        best: '1',
        wall: 'bcTks4R1',
        angle: '-170',
        metres: '830',
        time: '4.12',
        steer: '-.15',
        inside: '1',
        seen: '1',
      })
      const packed = encodeShareState(share(view))
      expect(encodeShareState(share(readView(decodeShareState(packed))))).toBe(packed)
    }
    const view = readView({ step: 'bad', best: '-6', need: '65', angle: 'Infinity', metres: '99999', wall: '?!' })
    expect(view).toMatchObject({ shot: 'cluster', need: 25, better: 0, site: { metres: 1700 }, trail: '' })
  })
})
