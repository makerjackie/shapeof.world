import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { SCAN_AT } from './connections'
import { createDirector, initialView, MOVED, sectionFor, shared } from './director'
import { DEFAULTS, LABS, MOST, SHOTS, TARGET, duration, isLab, minuteAt, momentAt, onRoad, over, plan, type Lab } from './model'
import { SCRIPT } from './script'

const labs = Object.keys(LABS) as Lab[]
const reopen = (d: ReturnType<typeof createDirector>) => initialView(decodeShareState(encodeShareState(shared(d.snapshot()))), false)
const run = (d: ReturnType<typeof createDirector>, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) d.tick(1 / 60) }

describe('airport director', () => {
  it('enters every scene from any previous perspective without carrying its overlays', () => {
    const d = createDirector({ v: '2', step: 'push', task: 'fuel', delay: '10' }, false)
    expect(d.schedule().push).toBe(54)
    for (const step of [...SHOTS].reverse()) {
      d.steer({ turn: 1, lift: .5, zoom: .74 })
      d.inspect()
      d.enter(step)
      expect(d.snapshot()).toMatchObject({
        step, paused: false, cut: sectionFor(step), note: false, held: false, turn: 0, lift: 0, zoom: 1, u: 0,
      })
      expect(SCRIPT[step].detail).toBeTruthy()
    }
  })
  it('restores a shared moment and discards out of range or unknown input', () => {
    const d = createDirector({}, false)
    d.enter('load'); d.skip(.48)
    d.steer({ turn: -1.98, lift: .342, zoom: .68 })
    d.toggleNight(); d.inspect()
    expect(reopen(d)).toEqual(d.snapshot())
    // The shared URL rounds numeric values to five decimal places.
    d.steer({ turn: Math.PI * 5.4, lift: -.316224, zoom: 2 / 3 })
    const copy = reopen(d)
    for (const k of ['turn', 'lift', 'zoom'] as const) expect(copy[k]).toBeCloseTo(d.view[k], 5)
    const wrong = initialView({ v: '2', step: 'nav', u: '2.3', lift: '999', zoom: 'nan', delay: '343',
      task: 'other', note: 'onclick', paused: 'false' }, true)
    expect(wrong).toMatchObject({ step: 'counter', task: 'bags', delay: MOST, u: 1, zoom: 1, lift: 1.56, note: false, paused: true })
  })
  it('sends links to steps that are gone to the nearest one left', () => {
    for (const [old, now] of Object.entries(MOVED)) {
      expect(SHOTS).not.toContain(old)
      const view = initialView({ step: old, u: '.8', turn: '1.2', zoom: '.4', cut: '1', station: 'fuel', occupied: '1' }, false)
      expect(view).toMatchObject({ step: now, u: 0, turn: 0, zoom: 1, cut: sectionFor(now) })
    }
  })
  it('opens an old comparison at the planned departure, with the same delay', () => {
    for (const [task, step] of [['bags', 'delay'], ['fuel', 'fuel'], ['clean', 'fuel']] as const) {
      const view = initialView({ step: 'delay', task, delay: '10', u: '.87', tried: '1' }, false)
      expect(view).toMatchObject({ step, delay: 10, tried: true, task: LABS[step].task })
      expect(minuteAt(step, view.u, plan(view))).toBeCloseTo(TARGET)
    }
    expect(initialView({ step: 'delay', u: '.4' }, false)).toMatchObject({ step: 'delay', u: 0, tried: false })
    expect(initialView({ step: 'push', u: '.4', task: 'clean', delay: '10' }, false)).toMatchObject({ step: 'push', u: .4, task: 'fuel' })
  })
  it('holds the vehicle where it is while everybody else carries on', () => {
    for (const lab of labs) {
      const d = createDirector({}, false)
      d.enter(lab); run(d, 3)
      expect(d.movable()).toBe(true)
      const own = d.minute() - d.view.delay
      d.grab(true); run(d, 6)
      expect(d.snapshot()).toMatchObject({ held: true, tried: true })
      expect(d.view.delay).toBeGreaterThan(8)
      expect(d.minute() - d.view.delay).toBeCloseTo(own)
      expect(onRoad(lab, d.minute(), d.schedule())).toBe(true)
      d.grab(false)
      const { delay } = d.view
      run(d, 40)
      expect(d.view.delay).toBe(delay)
      expect(d.finished()).toBe(true)
      expect(d.playing()).toBe(false)
      expect(d.minute()).toBeCloseTo(over(d.schedule()))
      // Taking hold again starts from an on-time flight, back on the road.
      d.grab(true); d.tick(.1)
      expect(d.movable()).toBe(true)
      expect(d.view.delay).toBeLessThan(1)
    }
  })
  it('lets go by itself at the longest delay', () => {
    const d = createDirector({ v: '2', step: 'delay' }, false)
    d.grab(true); run(d, 20)
    expect(d.view.held).toBe(false)
    expect(d.view.delay).toBeCloseTo(MOST)
  })
  it('lets the guide show a ten-minute hold, and carries the result into the next steps', () => {
    const d = createDirector({ v: '2', step: 'fuel' }, false)
    expect(d.snapshot().tried).toBe(false)
    d.lean(10); run(d, 60)
    expect(d.view.delay).toBeCloseTo(10)
    expect(d.finished()).toBe(true)
    d.enter('push')
    expect(d.schedule().push - TARGET).toBeCloseTo(8)
    d.enter('climb')
    expect(d.schedule().next).toBeCloseTo(4)
    d.enter('delay')
    expect(d.snapshot()).toMatchObject({ ...DEFAULTS, tried: false })
    d.toggleNight(); d.steer({ turn: 2, lift: 1, zoom: .71 })
    expect(d.playing()).toBe(true)
    d.reset()
    expect(d.snapshot()).toMatchObject({ ...DEFAULTS, night: false, tried: false, zoom: 1, step: 'delay' })
  })
  it('goes straight to the outcome when motion is reduced', () => {
    const d = createDirector({ v: '2', step: 'delay' }, true)
    expect(d.movable()).toBe(true)
    d.tick(5); expect(d.view.delay).toBe(0)
    d.grab(true); run(d, 5); d.grab(false)
    expect(d.view.delay).toBeGreaterThan(8)
    expect(d.finished()).toBe(true)
    expect(d.view.paused).toBe(true)
    d.enter('fuel'); d.lean(10)
    expect(d.view.delay).toBe(10)
    expect(d.finished()).toBe(true)
    expect(d.view.held).toBe(false)
  })
  it('opens the sorting hall after the scan, once, unless the visitor has chosen', () => {
    const d = createDirector({}, false)
    d.enter('sort'); run(d, 4); expect(d.view.cut).toBe(false)
    run(d, 3); expect(d.view.cut).toBe(true)
    d.enter('sort'); d.section(); d.section(); run(d, 7); expect(d.view.cut).toBe(false)
  })
  it('does not run through a paused shot, an inspection or a reduced-motion preference', () => {
    const d = createDirector({}, true)
    const still = d.view.u
    d.tick(12); expect(d.view.u).toBe(still)
    d.toggle(); d.tick(1); expect(d.view.u).toBeGreaterThan(still)
    d.inspect(); const at = d.view.u
    d.tick(18); expect(d.view.u).toBe(at)
    d.inspect(); d.skip(.83); d.tick(4); expect(d.view.u).toBe(.83)
    d.enter('load'); expect(d.view.paused).toBe(true)
  })
  it('fires cues on forward crossings, never when seeking or entering', () => {
    const d = createDirector({}, false)
    const heard: string[] = []
    d.setSound({ enable: async () => true, dispose() {}, update() {}, mute() {}, cue: name => heard.push(name) })
    for (const [id, at, cue] of [['counter', .17, 'scan'], ['sort', SCAN_AT, 'scan'], ['push', .015, 'ready']] as const) {
      d.enter(id); heard.length = 0
      d.skip(at - .005); d.tick(8); expect(heard).toEqual([])
      d.toggle(); d.tick(.01 * duration(id)); d.tick(.2)
      expect(heard).toEqual(['click', cue])
    }
    d.enter('delay'); heard.length = 0
    run(d, 40)
    expect(heard).toEqual(['ready'])
  })
  it('keeps the reduced-motion frame of each step inside the step', () => {
    for (const step of SHOTS) {
      const d = createDirector({ v: '2', step }, true)
      expect(d.view.u).toBeGreaterThan(0)
      expect(d.view.u).toBeLessThan(1)
      if (isLab(step)) expect(d.view.u).toBeLessThan(momentAt(step, TARGET))
    }
  })
})
