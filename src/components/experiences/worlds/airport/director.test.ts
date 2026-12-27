import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { SCAN_AT } from './connections'
import { createDirector, initialView, sectionFor } from './director'
import {
  DEFAULTS, SHOTS, TARGET, TOUCH_AT, clock, duration, flight, ground, minuteAt, plan, preceding, releaseAt,
} from './model'
import { SCRIPT } from './script'

describe('airport director', () => {
  it('enters every scene from any previous perspective without carrying its overlays', () => {
    const d = createDirector({ task: 'fuel', delay: '10', occupied: '1' }, false)
    for (const step of [...SHOTS].reverse()) {
      d.steer({ turn: 1, lift: .5, zoom: .74 })
      d.inspect()
      d.enter(step)
      expect(d.snapshot()).toMatchObject({
        step, paused: false, cut: sectionFor(step), note: false, turn: 0, lift: 0, zoom: 1, u: 0,
      })
      expect(SCRIPT[step].detail).toBeTruthy()
      expect(d.schedule().push).toBe(54)
    }
  })
  it('restores a shared moment and discards out of range or unknown input', () => {
    const d = createDirector({}, false)
    d.enter('together'); d.skip(.48)
    d.steer({ turn: -1.98, lift: .342, zoom: .68 })
    d.toggleNight(); d.inspect()
    const restored = initialView(decodeShareState(encodeShareState({ ...d.snapshot() })), false)
    expect(restored).toEqual(d.snapshot())
    // The shared URL rounds numeric values to five decimal places.
    d.steer({ turn: Math.PI * 5.4, lift: -.316224, zoom: 2 / 3 })
    const copy = initialView(decodeShareState(encodeShareState({ ...d.snapshot() })), false)
    for (const k of ['turn', 'lift', 'zoom'] as const) expect(copy[k]).toBeCloseTo(d.view[k], 5)
    const wrong = initialView({ step: 'nav', u: '2.3', lift: '999', zoom: 'nan', delay: '343',
      task: 'other', note: 'onclick', paused: 'false' }, true)
    expect(wrong).toMatchObject({ step: 'approach', task: 'bags', delay: 20, u: 1, zoom: 1, lift: 1.56, note: false, paused: true })
  })
  it('preserves the 17:46 comparison on every delay link despite URL rounding', () => {
    const d = createDirector({ step: 'delay' }, false)
    for (const task of ['bags', 'clean', 'fuel'] as const) for (let delay = 0; delay <= 20; delay++) {
      d.change({ task, delay })
      const copy = initialView(decodeShareState(encodeShareState({ ...d.snapshot() })), false)
      expect(clock(minuteAt(copy.step, copy.u, plan(copy)), true)).toBe('17:46:00')
    }
    expect(initialView({ step: 'delay', u: '.59', delay: '9' }, false).u).toBe(.59)
  })
  it('restores the selected vehicle and leaves its close-up on the next step', () => {
    const d = createDirector({ step: 'service' }, false)
    d.inspectStation('catering')
    expect(d.playing()).toBe(false)
    expect(initialView(decodeShareState(encodeShareState({ ...d.snapshot() })), false))
      .toMatchObject({ step: 'service', station: 'catering', note: true })
    d.inspect()
    expect(d.view.station).toBe('none')
    expect(d.playing()).toBe(true)
    d.inspectStation('fuel')
    d.enter('board')
    expect(d.view.station).toBe('none')
    d.inspectStation('loader')
    expect(d.view.note).toBe(false)
  })
  it('lets the guide demonstrate a delay, then restores both variables and view', () => {
    const d = createDirector({ step: 'delay' }, false)
    expect(d.snapshot().tried).toBe(false)
    d.change({ delay: 10 }, true)
    expect(d.playing()).toBe(true)
    expect(d.snapshot().tried).toBe(true)
    expect(d.schedule().push).toBe(48)
    d.change({ task: 'clean' })
    expect(d.schedule().next).toBe(2)
    expect(minuteAt('delay', d.view.u, d.schedule())).toBeCloseTo(TARGET)
    expect(d.playing()).toBe(false)
    d.change({ task: 'fuel' })
    expect(d.schedule().next).toBe(4)
    d.toggleNight(); d.steer({ turn: 2, lift: 1, zoom: .71 })
    d.reset()
    expect(d.snapshot()).toMatchObject({ ...DEFAULTS, night: false, tried: false, zoom: 1, step: 'delay' })
    expect(d.schedule().push).toBe(TARGET)
  })
  it('does not run through a paused shot, an inspection or a reduced-motion preference', () => {
    const d = createDirector({}, true)
    d.tick(12); expect(d.view.u).toBe(.47)
    d.toggle(); d.tick(1); expect(d.view.u).toBeGreaterThan(.47)
    d.inspect(); const at = d.view.u
    d.tick(18); expect(d.view.u).toBe(at)
    d.inspect(); d.skip(.83); d.tick(4); expect(d.view.u).toBe(.83)
    d.enter('board'); expect(d.view.paused).toBe(true)
  })
  it('fires cues on forward crossings, never when seeking or entering', () => {
    const d = createDirector({}, false)
    const heard: string[] = []
    d.setSound({ enable: async () => true, dispose() {}, update() {}, mute() {}, cue: name => heard.push(name) })
    for (const [id, at, cue] of [['touchdown', TOUCH_AT, 'touch'], ['transfer', 24.5 / 51.5, 'scan'], ['board', .121, 'scan'], ['sort', SCAN_AT, 'scan'], ['queue', releaseAt(d.schedule()), 'ready']] as const) {
      d.enter(id); heard.length = 0
      d.skip(at - .005); d.tick(8); expect(heard).toEqual([])
      d.toggle(); d.tick(.01 * duration(id)); d.tick(.2)
      expect(heard).toEqual(['click', cue])
    }
    d.enter('queue'); d.change({ occupied: true }); heard.length = 0
    d.tick(4.2)
    expect(heard).toEqual([])
    d.tick(2.5)
    expect(heard).toEqual(['ready'])
  })
})

describe('physical and editorial time', () => {
  it('matches the arrival clock and speed across all continuous cuts', () => {
    const p = plan(DEFAULTS)
    for (const [a, b] of [['approach', 'touchdown'], ['touchdown', 'taxi'], ['taxi', 'dock']] as const) {
      expect(minuteAt(a, 1, p)).toBeCloseTo(minuteAt(b, 0, p))
      expect(flight(a, 1, p).speed).toBeCloseTo(flight(b, 0, p).speed)
    }
    expect(flight('touchdown', TOUCH_AT, p).z).toBeCloseTo(-1140)
    expect(minuteAt('dock', .3, p)).toBeCloseTo(0)
  })
  it('never shows the two travellers together before both have boarded', () => {
    for (const task of ['bags', 'clean', 'fuel'] as const) for (const delay of [0, 3, 6, 10, 20]) {
      const p = plan({ task, delay, occupied: false })
      const g = ground(minuteAt('together', 0, p), p)
      expect(g.board).toBeCloseTo(1); expect(g.transfer).toBeCloseTo(1)
      expect(minuteAt('together', 1, p)).toBeLessThanOrEqual(p.push)
    }
  })
  it('starts line-up only when released, with no second penalty for late arrivals', () => {
    for (const delay of [0, 9, 10, 11, 12, 17]) {
      const p = plan({ task: 'bags', delay, occupied: true })
      const r = releaseAt(p)
      expect(flight('queue', r, p).x).toBeCloseTo(-278)
      expect(flight('queue', r + .09, p).x).toBeLessThan(-278)
      expect(minuteAt('queue', 0, p)).toBeCloseTo(p.runwayReady - 1.7)
      expect(minuteAt('queue', r, p)).toBeCloseTo(p.takeoff - 1.23)
      const lead = (u: number) => preceding(minuteAt('queue', u, p), p)
      if (p.runwayReady <= p.runwaySlot) {
        // Include the equality case, where the two waits overlap exactly.
        expect(lead(0).visible).toBe(true)
        expect(lead(r).z).toBeCloseTo(flight('climb', 33 / 54, p).z)
      } else {
        expect(lead(0).z).toBeGreaterThan(-150)
        expect(lead(r).visible).toBe(false)
      }
      expect(lead(r + .08).y).toBeGreaterThan(0)
      expect(minuteAt('queue', 1, p)).toBeCloseTo(minuteAt('climb', 0, p))
      expect(clock(minuteAt('climb', 33 / 54, p), true)).toBe(clock(p.takeoff, true))
    }
  })
})
