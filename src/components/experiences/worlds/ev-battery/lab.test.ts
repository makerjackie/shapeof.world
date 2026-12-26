import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { experiment, focus, restore, scrub, setup, share, STEPS, type Live } from './lab'
import { atDistance, NIGHT, trip } from './model'

describe('EV experiment guide',()=>{
  for (const [id] of STEPS) {
    it('enters '+id+' from any other step and demonstrates it without changing chapter',()=>{
      const l = restore({},false)
      for (const [other] of STEPS) {
        Object.assign(l,setup(other,l),{ hand:{ yaw:2.5, pitch:.5, zoom:3.17 }, tried:true, pedal:true, playing:true })
        Object.assign(l,setup(id,l))
        expect(focus(l)).toBe(id)
        expect(l.playing).toBe(false)
        expect(l.pedal).toBe(false)
        expect(l.tried).toBe(false)
        expect(l.hand).toEqual({ yaw:0, pitch:0, zoom:1 })
        Object.assign(l,experiment(l))
        expect(focus(l)).toBe(id)
      }
    })
  }
  it('compares the same first 100 km across town and after plugged-in preheating',()=>{
    const l = restore({},false)
    for (const temp of [-20, 0, 25]) {
      for (const name of ['traffic','grid'] as const) {
        Object.assign(l,setup(name,l),{temp})
        Object.assign(l,experiment(l))
        const point = atDistance(trip(temp,l.way,l.help,l.hours),l.road)
        expect(point.km).toBeCloseTo(100,6)
        expect(point.hours).toBeCloseTo(100/30,5)
      }
    }
  })
  it('stops all three manual timelines without overshooting',()=>{
    for (const mode of ['night','miles','inside'] as const) {
      const l = { ...restore({},false),mode,playing:true,road:0 }
      scrub(l,.05)
      expect(l.playing).toBe(true)
      scrub(l,80)
      expect(l.playing).toBe(false)
      expect(mode === 'night' ? l.hours : mode === 'miles' ? l.road : l.deep).toBe(mode === 'night' ? NIGHT : 1)
    }
  })
  it('uses the chosen parking time for the drive and both route types',()=>{
    const l = restore({},false)
    l.tried = true
    l.hours = 5.8
    for(const step of ['scan','drive','traffic','grid','heater','pump'] as const) {
      Object.assign(l,setup(step,l))
      expect(l.hours).toBeCloseTo(5.8)
    }
    const fresh = restore({},false)
    expect(setup('drive',fresh).hours).toBe(NIGHT)
  })
})

describe('EV links',()=>{
  const roundTrip = (l:Live) => restore(decodeShareState(encodeShareState(share(l))),true)
  it('round-trips measured state, including the viewing angle and ongoing temperature changes',()=>{
    for (const [id] of STEPS) {
      const l = restore({},false)
      Object.assign(l,setup(id,l))
      Object.assign(l,experiment(l),{ tried:true, hand:{ yaw:1.3542,pitch:-.04,zoom:1.4 } })
      if (id === 'warm') l.chargingTemp = 17.32
      if (id === 'metal') l.metal = .34
      if (id === 'drive') l.road = .5379
      const copy = roundTrip(l)
      // URL encoding stores five fractional places even for an exact 100 km reference run.
      expect(encodeShareState(share(copy))).toBe(encodeShareState(share(l)))
      if (l.mode === 'miles') expect(copy.road).toBeCloseTo(l.road,5)
      expect(copy.playing).toBe(false)
      expect(focus(copy)).toBe(id)
    }
  })
  it('keeps the original meanings of pre-guide road, cell and charging links',()=>{
    const route = restore({mode:'miles',way:'city',help:'101'},false)
    expect(route.help).toEqual({ plug:true,pump:true,seats:false })
    expect(route.road).toBe(1)
    expect(route.hours).toBe(NIGHT)
    expect(restore({mode:'inside',deep:'.66'},false).deep).toBeCloseTo(.66)
    expect(restore({mode:'charge',power:'1'},false).limit).toBe(false)
  })
  it('holds a shared charge reading, preserving old links that lack a recorded temperature',()=>{
    const l = restore({ mode:'charge', power:'1', warmed:'1', cellTemp:'14.58' },false)
    expect(l.chargingTemp).toBeCloseTo(14.58)
    expect(l.chargeHeld).toBe(true)
    expect(experiment(l).chargeHeld).toBe(false)
    expect(setup('metal',l).chargeHeld).toBe(false)
    expect(restore({ mode:'charge', power:'1' },false).chargeHeld).toBe(false)
    const reopened = roundTrip({ ...l, warmed:false, limit:false, metal:.31 })
    expect(reopened.metal).toBeCloseTo(.31)
    expect(reopened.chargeHeld).toBe(true)
  })
  it('treats corrupted readings as missing and preserves valid zeroes',()=>{
    expect(restore({ mode:'unknown' },false).hours).toBe(0)
    expect(restore({ mode:'charge', power:'bad' },false).limit).toBe(true)
    expect(restore({ mode:'charge', power:'0' },false).limit).toBe(false)
    for (const [key, warmed] of [['metal','0'],['cellTemp','1']]) {
      const data = { mode:'charge', warmed }
      expect(restore({ ...data,[key]:'Infinity' },false).chargeHeld).toBe(false)
      expect(restore({ ...data,[key]:'0' },false).chargeHeld).toBe(true)
    }
    expect(restore({ mode:'inside', deep:'NaN' },false).playing).toBe(true)
    expect(restore({ mode:'inside', deep:'0' },false).playing).toBe(false)
  })
  it('ignores invalid flags and clamps extreme camera values before the first paint',()=>{
    const l = restore({ mode:'unknown',temp:'-70',help:'555',yaw:'NaN',pitch:'20',zoom:'-3',metal:'55' },false)
    expect(l.mode).toBe('night')
    expect(l.temp).toBe(-20)
    expect(l.hand).toEqual({ yaw:0,pitch:1,zoom:.6 })
    expect(l.help.plug).toBe(false)
    expect(l.metal).toBe(1)
  })
})
