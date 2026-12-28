import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { rainAt, STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { canClear, compareAtCursor, Director, grateBlocked, observe, seekStorm, start, timed, visitStep } from './director'
import { advance, catchment as c, depth, initialDrainage, poolVolume, pumpPower, rainRate } from './model'
import { pointsFor } from './points'
import { compareStorm, measurement, timeLabel } from './replay'
import { aim } from './view'
import { describe as snapshot, restore } from './share'
import { pausedFinding } from './story'

describe('one storm, two runs', () => {
  it('conserves each store at every second, including overflow, with one 28.2 mm hyetograph', () => {
    const street = poolVolume(.044)
    const road = compareStorm('storm', 0, 120)
    const river = compareStorm('tide', 0, 120, 300)
    for (const series of [road.baseline, road.changed!, river.baseline, river.changed!]) {
      expect(series).toHaveLength(STORM_SECONDS + 1)
      let total = 0, worst = 0
      for (const [t, sample] of series.entries()) {
        const { well, street: pond, inletTotal, outTotal, spillTotal, rainTotal, inletRate, outletRate, pumpRate } = sample
        expect(sample.time).toBe(t)
        worst = Math.max(worst, Math.abs(street + total - inletTotal - pond - spillTotal),
          Math.abs(2.1 + inletTotal - outTotal - well), Math.abs(total - rainTotal))
        if (well < 0 || well > c.wetWell || pond < 0 || pond > poolVolume(c.kerb) ||
          inletRate < 0 || inletRate > c.inlet + 1e-12 || outletRate < 0 || outletRate > c.gravity + c.pump + 1e-12 ||
          (well >= c.pumpOn && pumpRate === 0) || (well <= c.pumpOff && pumpRate !== 0)) throw Error('t=' + t)
        total += rainRate(rainAt(t))
      }
      expect(worst).toBeLessThan(1e-8)
      expect(total).toBeCloseTo(.0282 * 4320 * .84, 9)
    }
    expect(road.baseline.at(-1)!.spillTotal).toBeGreaterThan(0)
    expect(river.baseline).toEqual(road.changed)
  })

  it('changes intake immediately but never erases stored water at the instant of clearing', () => {
    const { baseline: a, changed: b } = compareStorm('storm', 120, 120)
    expect(b!.slice(0, 120)).toEqual(a.slice(0, 120))
    expect(a[120].street).toBe(b![120].street)
    expect(a[120].well).toBe(b![120].well)
    expect(a[120].inletRate * 1000).toBeCloseTo(22)
    expect(b![120].inletRate * 1000).toBeCloseTo(178)
    expect(b![120].pumpRate).toBe(0)
    expect(pumpPower(b![180].pumpRate)).toBeCloseTo(6.52, 2)
    expect(a[180].pumpRate).toBe(0)
    expect(depth(b![180])).toBeLessThan(depth(a[180]))
  })

  it('changes only the outlet on the second screen, then responds to the wet-well thresholds', () => {
    const { baseline: a, changed: b } = compareStorm('tide', 540, 120, 300)
    expect(b!.slice(0, 300)).toEqual(a.slice(0, 300))
    expect(a[300].street).toBe(b![300].street)
    expect(a[300].well).toBe(b![300].well)
    expect(a[300].outletRate * 1000).toBeCloseTo(101)
    expect(b![300].outletRate * 1000).toBeCloseTo(235)
    expect(b![540].pumpRate).toBe(0)
    expect(a[540].pumpRate).toBeGreaterThan(0)
    expect(depth(b![540])).toBeLessThan(depth(a[540]))
  })

  it('bounds corrupt times, rain and starting stores and respects exact switch levels', () => {
    const p = restore({ step: 'storm', t: '-4', c: '1e30', l: 'NaN' })
    expect(p.replay).toMatchObject({ second: 0, clearAt: STORM_SECONDS - 1 })
    expect(p.replay!.lowAt).toBeUndefined()
    const dry = { rain: 0, tide: 1, clear: true }
    expect(advance(initialDrainage(0, c.pumpOn), dry, .5).pumping).toBe(true)
    expect(advance({ ...initialDrainage(0, c.pumpOff), pumping: true }, dry, .5).pumping).toBe(false)
    const initial = initialDrainage(Infinity, NaN)
    for (const invalid of [NaN, -Infinity, Infinity, -10, 1e30]) {
      expect(advance(initial, dry, invalid)).toBe(initial)
      const out = advance(initial, { ...dry, rain: invalid, tide: invalid }, .5)
      expect([out.well, out.street, out.rainTotal, out.outTotal, out.spillTotal].every(Number.isFinite)).toBe(true)
      expect(out.street + out.well + out.outTotal + out.spillTotal).toBeCloseTo(out.rainTotal)
    }
  })
})

describe('storm transport and bookmarks', () => {
  it('puts the measured difference between the two runs in the paused caption', () => {
    const tx = <T,>(text: T) => text
    const initial = compareStorm('storm', 89, 90)
    const caption = (second: number) => pausedFinding({ ...initial, second }, false, tx)
    expect(caption(89)).toBeUndefined()
    expect(caption(90)).toBeUndefined()
    expect(caption(186)).toContain('51')
    expect(caption(186)).toContain('03:06')
    const tide = compareStorm('tide', 480, 90, 245)
    expect(pausedFinding(tide, true, tx)).toContain('70')
    expect(pausedFinding(tide, true, tx)).toContain('退潮')
    expect(pausedFinding(compareStorm('storm'), false, tx)).toBeUndefined()
  })

  it('lets the visible leaf pile trigger the first clearance, leaving later taps for inspection', () => {
    const p = restore({ step: 'storm', t: '120' })
    expect(canClear(p)).toBe(true)
    expect(canClear(observe(p, 'tide'))).toBe(false)
    expect(canClear({ ...p, detail: true })).toBe(false)
    expect(canClear(seekStorm(p, STORM_SECONDS))).toBe(false)
    expect(canClear(compareAtCursor(compareAtCursor(p)))).toBe(false)
  })

  it('keeps the leaves, the outlet and the station gate inside the picture on every shape of phone', () => {
    const street = restore({ step: 'storm', t: '120' })
    const tide = restore({ step: 'tide', t: '540', c: '120', l: '300' })
    const camera = new PerspectiveCamera(26, 1, .035, 1000)
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [667, 375], [844, 390], [1440, 900]]) {
      for (const p of [street, tide, compareAtCursor(tide), observe(street, 'metro')]) {
        const director = new Director(p, true)
        director.resize(w, h)
        director.tick({ ...p }, 0, true)
        aim(camera, director.view, w, h)
        const point = new Vector3(...pointsFor(p)[0][2]).project(camera)
        expect(Math.abs(point.x)).toBeLessThan(.86)
        expect(Math.abs(point.y)).toBeLessThan(.72)
      }
    }
  })

  it('keeps the same recorded water through a watchpoint, chapter change and return', () => {
    const first = restore({ step: 'storm' })
    expect(first.running).toBe(true)
    const cleared = compareAtCursor(seekStorm(first, 120))
    expect(cleared.running).toBe(false)
    const atPump = observe(seekStorm(cleared, 300), 'tide')
    const tide = visitStep('tide', atPump)
    expect(tide.replay!.second).toBe(300)
    expect(tide.replay!.baseline).toEqual(cleared.replay!.changed)
    expect(tide.acted).toBe(false)
    const lowered = compareAtCursor(tide)
    const active = observe(seekStorm(lowered, 540), 'metro')
    const water = measurement(active.replay!, true)
    const packed = encodeShareState(snapshot(active, water))
    expect(packed.length).toBeLessThan(55)
    const saved = restore(decodeShareState(packed))
    expect(saved).toMatchObject({ acted: true, gate: true, running: false })
    expect(measurement(saved.replay!, saved.acted)).toEqual(water)
    const back = visitStep('storm', saved)
    const again = visitStep('tide', back)
    expect(again.replay!.second).toBe(540)
    expect(measurement(again.replay!, again.acted)).toEqual(water)
  })

  it('restores the selected run and watchpoint after the final step or a tour detour', () => {
    const tide = restore({ step: 'tide', t: '540', c: '120', l: '300', gate: '1' })
    const lastStep = visitStep('return', { ...tide, running: true })
    expect(lastStep.replay).toBeUndefined()
    const back = visitStep('tide', visitStep('slice', lastStep))
    expect(back).toMatchObject({ running: false, gate: true, acted: false })
    expect(back.replay).toEqual(tide.replay)
    expect(grateBlocked(seekStorm(back, 119))).toBe(true)
    expect(grateBlocked(seekStorm(back, 120))).toBe(false)
    const active = compareAtCursor(back)
    const fromEnd = visitStep('tide', visitStep('return', active))
    expect(fromEnd.acted).toBe(true)
    expect(measurement(fromEnd.replay!, true)).toEqual(measurement(active.replay!, true))
  })

  it('preserves zero-second actions, an inactive B run and an early cursor on a replay', () => {
    const p = compareAtCursor(timed(start('storm')))
    const tide = compareAtCursor(visitStep('tide', p))
    const other = compareAtCursor(tide)
    const packed = encodeShareState(snapshot(other, measurement(other.replay!, false)))
    expect(packed).toContain('c:0')
    expect(packed).toContain('l:0')
    const saved = restore(decodeShareState(packed))
    expect(saved).toMatchObject({ acted: false, trial: 1, running: false })
    expect(saved.replay!.changed).toEqual(tide.replay!.changed)
    const before = restore({ step: 'tide', t: '90', c: '120', l: '300', act: '1' })
    const d = new Director(before, true)
    expect(d.tick(before, 0, true).f).toMatchObject({ tide: 1, blocked: 1 })
    expect(d.tick(seekStorm(before, 120), 0, true).f).toMatchObject({ tide: 1, blocked: 0 })
    expect(d.tick(seekStorm(before, 300), 0, true).f).toMatchObject({ tide: 0, blocked: 0 })
  })

  it('restores the same level, inlet phase and pump independently of frames, repeated actions and seeks', () => {
    const p = restore({ step: 'storm', t: '300', c: '120', act: '1' })
    const camera = new Director(p, false)
    const original = camera.tick(p, 0, false).f
    let next = p
    for (let i = 0; i < 40; i++) {
      next = compareAtCursor(seekStorm(next, i * 23))
      camera.tick(next, i / 61, false)
    }
    next = seekStorm(next, 300)
    const returned = camera.tick(next, 1 / 8, false).f
    for (const key of ['pump', 'gravity', 'flow', 'inletPhase', 'blocked', 'fill', 'pond', 'rise', 'slow'] as const) {
      expect(returned[key]).toBe(original[key])
    }
    expect(next.replay!.changed).toBe(p.replay!.changed)
  })

  it('starts a fresh comparison for a first action after 15:00 and never runs off the end', () => {
    const end = seekStorm(timed(start('storm')), 901, true)
    expect(end.running).toBe(false)
    expect(timeLabel(end.replay!.second)).toBe('15:00')
    const replay = compareAtCursor(end)
    expect(replay.replay).toMatchObject({ second: 0, clearAt: 0 })
    expect(replay.running).toBe(true)
    expect(replay.rain).toBe(84)
    expect(replay.replay!.changed![180].street).toBeLessThan(replay.replay!.baseline[180].street)
    expect(seekStorm(replay, 300).rain).toBe(156)
    expect(restore({ step: 'storm', rain: '60', d: '47', run: '0' }).replay).toBeUndefined()
    expect(restore({}).step).toBe('street')
  })
})
