import { readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stopAt, STOPS } from './acts-parts'
import { DOCK } from './arrival'
import { fly, handover, hoverLeft, limits, slopeAt, type Flight, type Pilot } from './lander'
import { chapterAt, chapters, clockAt, flightAt, FUEL, h, HOME, LANDED, massAt, pieceMass, recordings, rideSeconds, startOf, tanks, TOTAL, weights } from './mission'
import { EARTH, moonAt, shipAt } from './where'
import { calls, rideWords } from './words'

const flat = () => 0, fine = () => null
/** Flies until the ship is down, 400 seconds at most. */
function land(pilot: (f: Flight) => Pilot, bad: (x: number, z: number) => 'slope' | 'rocks' | null = fine) { const f = handover(); for (let i = 0; i < 400 * 60 && f.state === 'flying'; i++) fly(f, pilot(f), 1 / 60, flat, bad); return f }
const clamp = (v: number) => Math.min(1, Math.max(-1, v))
/** Someone who pulls back on the stick and holds the engine button whenever the ship sinks too fast. */
const steady = (goal: number) => (f: Flight): Pilot => { const off = goal - f.x, want = Math.sign(off) * Math.min(18, Math.abs(off) * 0.09), sink = Math.abs(off) > 40 ? Math.min(4, (f.y - 60) * 0.06) : Math.min(4, f.y * 0.07 + 0.7); return { x: clamp((want - f.vx) * 0.5), z: clamp(((-f.z) * 0.05 - f.vz) * 0.5), burn: -f.vy > sink } }

describe('landing by hand', () => {
  it('lets a steady pilot land past the crater with fuel to spare', () => {
    const f = land(steady(60))
    expect(f.state).toBe('down'); expect(f.hit.down).toBeLessThan(limits.down); expect(Math.abs(f.x - 60)).toBeLessThan(15); expect(hoverLeft(f)).toBeGreaterThan(45)
  })
  it('ends badly for one who does nothing, slides, or picks the wrong ground', () => {
    expect(land(() => ({ x: 0, z: 0, burn: false }))).toMatchObject({ state: 'crashed', why: 'fast' })
    expect(land(f => ({ x: -0.3, z: 0, burn: -f.vy > Math.min(4, f.y * 0.07 + 0.7) })).why).toBe('side')
    expect(land(steady(60), () => 'rocks').why).toBe('rocks')
  })
  it('burns fuel at the rate the engine really did, and falls once it is gone', () => {
    const start = handover(); expect(hoverLeft(start)).toBeGreaterThan(165); expect(hoverLeft(start)).toBeLessThan(190)
    const f = land(p => ({ x: 0, z: 0, burn: p.y < 200 })); expect(f.fuel).toBe(0); expect(f.why).toBe('fast')
  })
  it('measures the slope between the feet', () => { expect(slopeAt(0, 0, x => x * 0.25)).toBeCloseTo(14, 0); expect(slopeAt(0, 0, flat)).toBe(0) })
})

describe('what it weighed', () => {
  it('adds up to the whole rocket, more than nine tenths of it fuel', () => {
    const all = Object.values(weights).reduce((s, w) => s + w.all, 0); expect(Math.abs(all - TOTAL) / TOTAL).toBeLessThan(0.0005)
    expect(FUEL / TOTAL).toBeGreaterThan(0.92); expect(FUEL / TOTAL).toBeLessThan(0.94); expect(HOME / TOTAL).toBeLessThan(0.002)
    for (const id of ['s1', 's2', 's3'] as const) expect(tanks[id].reduce((s, v) => s + v, 0)).toBeCloseTo(weights[id].fuel, 3)
  })
  it('loses mass throughout the flight except when Columbia joins Eagle', () => {
    const left = Object.values(pieceMass).map(p => p.left); expect([...left].sort((a, b) => b - a)).toEqual(left); expect(Math.abs(left[left.length - 1])).toBeLessThan(TOTAL * 0.0005)
    let last = Infinity, time = -Infinity, joins = 0
    for (let i = 0; i <= 1200; i++) {
      const next = clockAt(i / 1200), m = massAt(next)
      if (time < DOCK && next >= DOCK) { joins++; expect(m - last).toBeGreaterThan(16) }
      else expect(m).toBeLessThanOrEqual(last + 1e-9)
      last = m; time = next
    }
    expect(joins).toBe(1)
    expect(last).toBeCloseTo(HOME / 1000, 5)
  })
  it('rests at every stop when taken apart', () => { for (let i = 0; i <= STOPS; i++) expect(stopAt(i / STOPS)).toBeCloseTo(i, 6) })
})

describe('the ride', () => {
  it('runs forward from the count-down to the ground', () => {
    let last = -Infinity; for (let i = 0; i <= 2000; i++) { const get = clockAt(i / 2000); expect(get).toBeGreaterThanOrEqual(last); last = get }
    expect(clockAt(0)).toBe(-9); expect(last).toBeGreaterThan(LANDED); expect(LANDED).toBeCloseTo(h(102, 45, 39.9), 3)
  })
  it('opens each part where its button says', () => { for (const c of chapters) expect(chapterAt(startOf(c.id)).chapter.id).toBe(c.id) })
  it('has words for every second and captions in order', () => {
    for (const c of chapters) {
      const { lines } = rideWords[c.id]; expect(lines[0].from).toBe(0); for (const l of lines) expect(l.from).toBeLessThan(c.seconds)
      let end = 0; for (const s of calls[c.id] ?? []) { expect(s.from).toBeGreaterThanOrEqual(end); expect(s.to).toBeGreaterThan(s.from); expect(s.to).toBeLessThanOrEqual(c.seconds); end = s.to }
    }
  })
  it('touches down when Aldrin calls the contact light', () => {
    const call = calls.land!.find(c => c.en === 'Contact light.')!, before = startOf('land') * rideSeconds - .001, at = (s: number) => clockAt((before + s) / rideSeconds)
    expect(at(call.from - 0.6)).toBeLessThan(LANDED); expect(at(call.to)).toBeGreaterThan(LANDED); expect(recordings.land.from + recordings.land.long).toBeLessThanOrEqual(chapters.find(c => c.id === 'land')!.seconds)
  })
  it('meets the Moon where the mission report says', () => {
    const get = h(75, 49, 50); expect(shipAt(get).distanceTo(moonAt(get)) - 1738).toBeGreaterThan(100); expect(shipAt(get).distanceTo(moonAt(get)) - 1738).toBeLessThan(260)
    expect(flightAt(h(2, 50, 13)).speed).toBeCloseTo(10.83, 1); expect(shipAt(h(2, 50, 13)).length() - EARTH).toBeCloseTo(334, -1.3)
    let slow = Infinity; for (let t = 4; t < 75; t += 0.5) slow = Math.min(slow, flightAt(h(t)).speed); expect(slow).toBeLessThan(1); expect(slow).toBeGreaterThan(0.8)
  })
})

it('keeps every file in the repository small', () => { const art = resolve(import.meta.dirname, 'art'); for (const name of readdirSync(art)) expect(statSync(resolve(art, name)).size, name).toBeLessThan(300_000); expect(readFileSync(resolve(import.meta.dirname, 'SOURCE.md'), 'utf8')).toContain('示意') })
