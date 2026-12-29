import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { DIVE, experiment, restore, run, setup, share, slide, steps, STEPS, viewOf, type Live, type StepId } from './lab'
import { COLD, LONGEST, OLDEST, WARM } from './model'
import { across, missing } from './words'

const at = (id: StepId, still = false) => { const l = restore({}, still); return Object.assign(l, setup(id, l)) }

describe('the way through', () => {
  it('goes from the closed battery to the lithium in the order of the slider', () => {
    expect(STEPS.slice(0, DIVE.length).map(([id]) => id)).toEqual([...DIVE])
    DIVE.forEach((id, k) => { expect(at(id).deep).toBe(k); expect(viewOf(at(id))).toBe('dive') })
  })
  for (const [id] of STEPS) it('enters ' + id + ' from any other step with a fresh view', () => {
    const l = restore({}, false)
    for (const [other] of STEPS) {
      Object.assign(l, setup(other, l), { hand: { yaw: 2.5, pitch: .5, zoom: 3.17 }, tried: true, held: true })
      Object.assign(l, setup(id, l))
      expect(l.step).toBe(id); expect(l.tried).toBe(false); expect(l.held).toBe(false); expect(l.hand).toEqual({ yaw: 0, pitch: 0, zoom: 1 })
      Object.assign(l, experiment(l)); expect(l.step).toBe(id)
    }
  })
  it('names the step nearest to the depth while the slider moves', () => {
    const l = at('pack')
    for (const [v, id] of [[.4, 'pack'], [.6, 'open'], [2, 'module'], [3.4, 'cell'], [5.6, 'home'], [6, 'home']] as const) { Object.assign(l, slide(l, v)); expect(l.step).toBe(id); expect(l.deep).toBe(v); expect(l.held).toBe(true) }
  })
  it('hides the downhill step from those who did not come from there', () => {
    expect(steps({ recovery: null }).some(([id]) => id === 'regen')).toBe(false)
    expect(steps(restore({ mode: 'charge', regen: '1' }, false)).some(([id]) => id === 'regen')).toBe(true)
  })
})

describe('one value per step', () => {
  it('runs every value to its goal without going past it', () => {
    for (const [id, key, goal] of [['move', 'charge', .1], ['winter', 'temp', COLD], ['fast', 'minutes', LONGEST], ['age', 'years', OLDEST]] as const) {
      const l = at(id); if (id === 'move') { run(l, 60); expect(l.charge).toBeCloseTo(.92) }
      Object.assign(l, experiment(l)); run(l, .05); expect(l.playing).toBe(true); expect(l[key]).not.toBe(goal)
      run(l, 80); expect(l.playing).toBe(false); expect(l[key]).toBe(goal)
    }
  })
  it('shows the end at once to those who asked for less motion', () => {
    for (const [id, key, goal] of [['move', 'charge', .1], ['winter', 'temp', COLD], ['fast', 'minutes', LONGEST], ['age', 'years', OLDEST]] as const) { const l = at(id, true); expect(l.playing).toBe(false); Object.assign(l, experiment(l)); expect(l.playing).toBe(false); expect(l[key]).toBe(goal) }
  })
  it('charges when the slider goes up and discharges when it goes down', () => {
    const l = at('move'); Object.assign(l, slide(l, .6)); expect(l.way).toBe(-1); Object.assign(l, slide(l, .6)); expect(l.way).toBe(-1); Object.assign(l, slide(l, .4)); expect(l.way).toBe(1); expect(l.playing).toBe(false)
  })
})

describe('links', () => {
  const again = (l: Live) => restore(decodeShareState(encodeShareState(share(l))), true)
  it('brings back every step as it was measured', () => {
    for (const [id] of STEPS) {
      const l = at(id); Object.assign(l, { tried: true, playing: false, hand: { yaw: 1.3542, pitch: -.04, zoom: 1.4 } })
      if (id === 'move') Object.assign(l, { charge: .47, way: 1 }); if (id === 'winter') l.temp = -7; if (id === 'fast') l.minutes = 21.5; if (id === 'age') l.years = 6.3
      const copy = again(l); expect(encodeShareState(share(copy))).toBe(encodeShareState(share(l))); expect(copy.step).toBe(id); expect(copy.playing).toBe(false)
      expect([copy.charge, copy.way, copy.temp, copy.minutes, copy.years].join()).toBe([l.charge, l.way, l.temp, l.minutes, l.years].join())
    }
  })
  it('opens links from before the battery was taken apart at the step that shows the same thing', () => {
    const old: Array<[Record<string, string>, StepId]> = [
      [{ mode: 'night', hours: '5.8' }, 'winter'], [{ mode: 'miles', way: 'city', help: '101' }, 'winter'], [{ mode: 'heat' }, 'winter'],
      [{ mode: 'inside', deep: '0' }, 'pack'], [{ mode: 'inside', deep: '.217' }, 'open'], [{ mode: 'inside', deep: '.401' }, 'cell'], [{ mode: 'inside', deep: '.66' }, 'roll'], [{ mode: 'inside', deep: '.855' }, 'layers'], [{ mode: 'inside', deep: '1' }, 'move'],
      [{ mode: 'charge', power: '1' }, 'fast'], [{ mode: 'charge', regen: '1' }, 'regen'], [{ mode: 'unknown' }, 'pack'],
    ]
    for (const [link, id] of old) { const l = restore(link, false); expect(l.step).toBe(id); expect(l.hand).toEqual({ yaw: 0, pitch: 0, zoom: 1 }) }
    expect(restore({ mode: 'miles', temp: '-7' }, false).temp).toBe(-7); expect(restore({ mode: 'miles' }, false).temp).toBe(COLD)
  })
  it('keeps broken and extreme values inside the page', () => {
    const l = restore({ step: 'winter', temp: '-70', yaw: 'NaN', pitch: '20', zoom: '-3' }, false)
    expect(l.temp).toBe(COLD); expect(l.hand).toEqual({ yaw: 0, pitch: 1, zoom: .6 })
    expect(restore({ step: 'winter', temp: 'bad' }, false).temp).toBe(WARM); expect(restore({ step: 'nowhere' }, false).step).toBe('pack')
    expect(restore({ step: 'fast', minutes: '900' }, false).minutes).toBe(LONGEST); expect(restore({ step: 'move', charge: '0' }, false).charge).toBe(0)
  })
})

describe('how wide the picture is', () => {
  it('says it in the unit one would use, with one figure', () => {
    for (const [metres, n, unit] of [[4.2, 4, '米'], [.93, 1, '米'], [.31, 30, '厘米'], [.0046, 5, '毫米'], [.00048, .5, '毫米'], [15e-6, 15, '微米'], [14e-9, 15, '纳米'], [3.3e-9, 3, '纳米']] as const) { const it = across(metres); expect(it.n).toBe(n); expect(it.line).toBe('画面宽约 {n} ' + unit) }
  })
  it('gives every missing kilometre of a cold day one cause', () => {
    for (let temp = COLD; temp <= WARM; temp++) { const { less, heat, battery, road } = missing(temp); expect(heat + battery + road).toBe(less); expect(Math.min(less, heat, battery, road)).toBeGreaterThanOrEqual(0) }
    const { less, heat, battery } = missing(COLD); expect(less).toBeGreaterThan(200); expect(battery).toBeLessThan(heat); expect(battery).toBeLessThan(less / 4)
  })
})
