import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { atlasPosition, BESIDE_AFRICA, DEG, GREENLAND } from './atlas-model'
import { join, PERIOD, TAU, wrap, zoomPhase } from './complex-mapping-model'
import { interpolate, type Motion } from './motion'
import {
  completed, focusLens, folding, moveStamp, OPENING, ORIGIN, restorePrint, sharePrint,
  startOf, STOPS, zoomBy, type Moment, type Paper, type Stop,
} from './print-state'

function roundTrip(stop: Stop, paper: Paper, shown = false) {
  const snapshot = { stop, paper, shown }
  const pack = (m: Moment) => encodeShareState(sharePrint(m))
  const restored = restorePrint(decodeShareState(pack(snapshot)))
  expect([restored.stop, restored.shown]).toEqual([stop, shown])
  expect(pack(restored)).toBe(pack(snapshot))
  return restored.paper
}

describe('the street across zoom levels', () => {
  it('returns to the same window after thousands of outward and inward pinches', () => {
    for (const n of [0, 1, 2, -1]) {
      const p = { ...startOf('inset'), turns: n }
      const { scale, angle, slope } = join(n)
      for (const step of [1, -1]) {
        for (let i = 0; i < 1500; i++) zoomBy(p, Math.log(scale)*step, angle*step)
        const phase = zoomPhase(p.zoom, p.rotate, slope)
        expect(Math.hypot(phase.re,phase.im)).toBeLessThan(1e-10)
      }
    }
  })

  it('preserves the sampling phase when zoom and rotation cross different boundaries', () => {
    const p = startOf('walk')
    let z = p.zoom, a = p.rotate
    const { slope } = join(p.turns)
    for (let j = 0; j < 500; j++) {
      const dz = .3 * Math.cos(j/30) + .047, da = .17 * Math.sin(j/37)
      z += dz
      a += da
      zoomBy(p,dz,da)
      const original = zoomPhase(z,a,slope), wrapped = zoomPhase(p.zoom,p.rotate,slope)
      expect(Math.abs(wrap(wrapped.re-original.re,PERIOD))).toBeLessThan(1e-11)
      expect(Math.abs(wrap(wrapped.im-original.im,TAU))).toBeLessThan(1e-11)
    }
  })

  it('keeps the complete print inside the lens and a movable grid clear of the pole', () => {
    expect(focusLens({ re:.02, im:-.04 })).toBe(ORIGIN)
    expect(focusLens({ re:3, im:4 })).toEqual({ re:.54, im:.72 })
    for (const v of [0,.0001,.2,.7,4]) {
      const mark = moveStamp({ re:v, im:-v })
      expect(Math.hypot(mark.re,mark.im)).toBeGreaterThanOrEqual(.11999)
      expect(Math.hypot(mark.re,mark.im)).toBeLessThanOrEqual(.81001)
    }
  })
})

describe('the moment in a share link', () => {
  it('opens retired surface links and unknown chapters at the double spiral', () => {
    for (const query of ['', 'fn:sin,component:im,amount:1', 'story:4,x:1,step:roll', 'cm:no-such-stop,f:1,z:-3']) {
      expect(restorePrint(decodeShareState(query))).toEqual({ stop:'walk', paper:OPENING, shown:false })
    }
    expect(OPENING.turns).toBe(2)
    expect(startOf('roll').turns).toBe(1)
  })

  it('restores every stop, before and after its gesture, including the signature', () => {
    for (const stop of STOPS) {
      const initial = startOf(stop)
      roundTrip(stop, initial)
      if (stop !== 'sign' && stop !== 'walk') roundTrip(stop, completed(stop,initial), true)
      expect(initial.signature).toBe(Number(stop === 'sign'))
    }
  })

  it('keeps unfinished cuts, folds, twists and a relocated island', () => {
    roundTrip('cut',{ ...startOf('cut'), cut:.51324 })
    roundTrip('unfold',{ ...startOf('unfold'), ...folding('unfold',.0008) })
    roundTrip('align',{ ...startOf('align'), turns:.88413 })
    roundTrip('globe',{ ...startOf('globe'), peel:.2567 })
    roundTrip('inset',{ ...startOf('inset'), zoom:.34, lens:{ re:.21, im:.15 } },true)
    roundTrip('compare',{ ...startOf('compare'), island:{ re:-21*DEG, im:.08312 } },true)
    roundTrip('roll',{ ...completed('roll',startOf('roll')), turns:-1,
      stamp:{ re:.2, im:-.55 }, lens:{ re:-.25, im:.3 } },true)
    const p = roundTrip('roll',{ ...startOf('roll'), ...folding('roll',.041) })
    expect(p.stamp).toBeUndefined()
  })

  it('clamps untrusted coordinates and accepts only complete joins on the rolled sheet', () => {
    const p = (q: string) => restorePrint(decodeShareState(q)).paper
    expect(p('cm:cut,c:28').cut).toBe(1)
    expect(p('cm:align,n:NaN').turns).toBe(startOf('align').turns)
    expect(p('cm:roll,n:0.9,f:-12').turns).toBe(1)
    expect(p('cm:globe,p:Infinity,u:0,v:0').lens).toBeUndefined()
    expect(p('cm:compare,y:100').island.im).toBe(GREENLAND.im)
    expect(p('cm:walk,z:NaN,a:200').rotate).toBe(Math.PI)
    expect(p('cm:walk,u:NaN,v:0.12').lens).toBeUndefined()
    expect(p('cm:walk,u:0.12').lens).toBeUndefined()
    expect(restorePrint({ cm:'inset', seen:'maybe' }).shown).toBe(false)
    expect(Math.abs(atlasPosition(p('cm:compare,x:3.14,y:-1.2').island).re)).toBeLessThan(.89)
  })

  it('reads progress and geographic positions from links made before moving the cut', () => {
    const slit = restorePrint(decodeShareState('cm:globe,p:0.271'))
    expect(slit.paper.peel).toBe(.271)
    expect(slit.shown).toBe(false)
    const island = restorePrint(decodeShareState('cm:compare,x:-0.41888,y:0'))
    expect(island.shown).toBe(true)
    expect(island.paper.island.re).toBeCloseTo(BESIDE_AFRICA.re, 5)
    expect(atlasPosition(island.paper.island).re).toBeCloseTo(0, 5)
  })
})

describe('moving a sheet by hand or with the next button', () => {
  it('uses exactly the same curvature at every intermediate fold', () => {
    for (const stop of ['unfold','roll'] as const) {
      const from = startOf(stop)
      const motion: Motion = { from, to: completed(stop,from), action:'fold', start:0, duration:1370 }
      for (let i=0; i<=50; i++) {
        const f = interpolate(stop,motion,i/50,false)
        expect(f).toMatchObject(folding(stop,f.flat))
      }
    }
  })

  it('removes the flat map as one piece before signing the street', () => {
    const motion: Motion = {
      from: completed('compare',startOf('compare')), to:startOf('sign'), action:'arrive', start:0, duration:1180,
    }
    for (const t of [.08,.37,.91]) {
      const f = interpolate('sign',motion,t,true)
      expect(f.peel).toBe(1)
      expect(f.turns).toBe(2)
      expect(f.focus).toBe(1)
      expect(f.globe).toBeGreaterThan(0)
    }
  })
})
