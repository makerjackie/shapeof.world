import { area,areaOf,remaining,perimeter } from './footprint'
import { describe,expect,it } from 'vitest'
import { probeAt, cooling, advance, appliances, electricity, dynamics, flushToilet, network, options, runoff, signal, stormBalance, stormStart, stormStep, supply, water, waterWeight, wireComparison, zoneOf, EV_KW, TOTAL_BATH, SUMP_L, catchment, STORM_SECONDS, bayDepth, streetDepth } from './model'
import { B1, DECK, floorY, HEIGHT, LEVELS, ROOF } from './plan'

describe('one block from parking to roof',()=>{
  it('deducts intersecting wall runs once and counts the balcony separately',()=>{
    expect(area('gross')).toBe(108)
    expect(area('inside')).toBeCloseTo(11.7*8.7)
    expect(area('clear')).toBeCloseTo(99.0882,5)
    expect(area('balcony')).toBeCloseTo(5.88,5)
    const remainingArea=areaOf(remaining([0,5,0,4],[[1,2,-1,5],[1,7,1,2],[4,6,5,7],[1.5,2,.2,.3]]))
    expect(remainingArea).toBe(20-4-4+1)
    const rect=perimeter([[0,2,0,6],[2,5,0,2],[2,5,2,6]])
    expect(rect.length).toBe(4)
    expect(rect.reduce((s,[a,b,c,d])=>s+b-a+d-c,0)).toBe(22)
  })
  it('shares one set of datums',()=>{
    expect(floorY(0)).toBe(B1)
    expect(floorY(12)).toBeCloseTo(DECK)
    expect(ROOF).toBeCloseTo(.45+LEVELS*HEIGHT)
    for(let f=1;f<LEVELS;f++) expect(floorY(f+1)-floorY(f)).toBeCloseTo(3.1)
    expect(waterWeight(180)).toBeCloseTo(1.7658)
  })
  it('balances the cooling load, electricity and outside heat without adding a second motor load',()=>{
    const o=options(),d=dynamics()
    o.on.ac=true
    const running=electricity(o,d)
    expect(cooling(running.powered.ac)).toEqual({work:1250,indoor:4000,outdoor:5250})
    o.on.ac=false
    expect(running.watts-electricity(o,d).watts).toBe(1250)
    expect(cooling(false)).toEqual({work:0,indoor:0,outdoor:0})
  })
  it('keeps comparable lengths and separates current from conductor area',()=>{
    const same=wireComparison(1,1)
    expect(same).toEqual({diameter:1,resistance:1,loss:1})
    expect(wireComparison(2,1).loss).toBe(.5)
    expect(wireComparison(1,2).loss).toBe(4)
    expect(wireComparison(2.5,0).loss).toBe(0)
    for(const area of [.5,1,1.5,2,2.5])expect(wireComparison(area,1).diameter**2).toBeCloseTo(area)
  })
  it('direct supply runs out of head; two parallel boosters restore it',()=>{
    const o=options(),d=dynamics()
    expect([1,5,6,14,15,24].map(zoneOf)).toEqual([0,0,1,1,2,2])
    o.open.shower=true
    for(let floor=1;floor<=24;floor++){
      o.floor=floor
      const w=water(o,d)
      expect(w.pressure).toBeGreaterThan(60)
      expect(w.pressure).toBeLessThanOrEqual(195)
    }
    o.zone=false
    expect(water(o,d).total).toBe(0)
    o.floor=4
    const one=water(o,d)
    o.open.sink=true; o.open.tub=true
    const many=water(o,d)
    expect(many.flows.shower).toBeLessThan(one.flows.shower)
    expect(many.total).toBeGreaterThan(one.total)
  })
  it('accounts for stored water, bath, floor pond, toilet, inlet and sewer',()=>{
    const o=options(),d=dynamics()
    Object.assign(o.open,{sink:true,shower:true,tub:true,toilet:true,washer:true})
    o.on.washer=true
    o.clog=.94
    flushToilet(d)
    advance(o,d,900)
    expect(d.bathL).toBeLessThan(TOTAL_BATH)
    expect(d.bathL).toBeGreaterThan(150)
    advance(o,d,180)
    expect(d.bathL).toBe(TOTAL_BATH)
    expect(d.pond).toBeGreaterThan(0)
    expect(d.used+6).toBeCloseTo(d.cistern+d.flush+d.waste+d.pond+d.bathL,7)
    o.clog=0; o.open.tub=false;o.open.shower=false;o.plug=false
    advance(o,d,700)
    expect(d.pond).toBe(0);expect(d.bathL).toBeCloseTo(0)
    expect(d.used+6).toBeCloseTo(d.cistern+d.flush+d.waste,7)
  })
  it('consumes only the usable drawdown after an outage; low floors stay wet',()=>{
    const o=options(),d=dynamics()
    o.grid=false; o.open.shower=true
    advance(o,d,1)
    expect(water(o,d).flows.shower).toBeGreaterThan(0)
    expect(supply(o,d).emergency).toBeTruthy()
    expect(supply(o,d).backup).toBeFalsy()
    advance(o,d,1200)
    expect(supply(o,d).backup).toBeTruthy()
    expect(d.used).toBeCloseTo(65)
    expect(water(o,d).total).toBe(0)
    o.floor=4
    expect(water(o,d).total).toBeGreaterThan(0)
    o.grid=true; advance(o,d,1)
    expect(supply(o,d).grid).toBeTruthy()
    expect(supply(o,d).pump).toBeFalsy()
    advance(o,d,5)
    expect(supply(o,d).pump).toBeTruthy()
    expect(supply(o,d).charge).toBeFalsy()
    advance(o,d,4)
    expect(supply(o,d).charge).toBeTruthy()
  })
  it('splits apartment and EV meters; lights survive isolation of the receptacles',()=>{
    const o=options(),d=dynamics()
    o.evs=12
    const e=electricity(o,d)
    expect(e.evKW).toBe(12*EV_KW)
    advance(o,d,3600)
    expect(d.kwh).toBeCloseTo(e.watts/1000)
    o.sockets=false
    expect(electricity(o,d).powered.tv).toBeFalsy()
    expect(electricity(o,d).powered.lights).toBeTruthy()
    o.grid=false; advance(o,d,.1)
    expect(electricity(o,d).evKW).toBe(0)
    expect(appliances.some(a=>electricity(o,d).powered[a])).toBeFalsy()
  })
  it('separates a delayed overload trip from the other circuits',()=>{
    const o=options(),d=dynamics()
    o.on.hair=o.on.heater=true
    advance(o,d,5)
    expect(d.trip.bath).toBe(0)
    advance(o,d,140)
    expect(d.trip.bath).toBe(1)
    expect(d.trip.main).toBe(0)
    expect(electricity(o,d).powered.hair).toBe(false)
    expect(electricity(o,d).powered.tv).toBe(true)
  })
  it('checks the radio path against wall openings and balcony glass in the same plan',()=>{
    const phone=probeAt(4.5,.96)!
    const gap=signal(phone,'entry','concrete')
    const wall=signal(phone,'entry','concrete',true)
    expect(gap.crossed).toBe(0)
    expect(wall.crossed).toBe(1)
    expect(gap.dbm-wall.dbm).toBeCloseTo(18)
    const balcony=signal(probeAt(.75,5.47)!,'living','brick')
    expect(balcony.crossed).toBe(1)
    expect(balcony.glass).toBe(1)
    expect(balcony.penalty).toBe(5)
    expect(probeAt(-2.15,1.60)).toBeUndefined()
    expect(probeAt(0,6.02)).toBeUndefined()
    expect(probeAt(NaN,0)).toBeUndefined()
    expect(probeAt(-2.15,-.66)).toEqual([-2.15,1.03,-.66])
    const near=signal([-1.85,.70,1.84],'living','brick')
    expect(near.distance).toBeCloseTo(.04)
    expect(near.dbm).toBeCloseTo(16-46.76)
  })
  it('distinguishes the radio link, WAN, and the local door station',()=>{
    const o=options(),d=dynamics(),n=()=>network(o,electricity(o,d))
    expect(n().connected).toBe(true)
    o.fiber=false
    expect(n().wifi).toBe(true)
    expect(n().connected).toBe(false)
    expect(n().intercom).toBe(true)
    o.fiber=true; o.on.router=false
    expect(n().wifi).toBe(false)
    expect(n().ont).toBe(true)
    expect(n().intercom).toBe(true)
    o.local=false
    expect(n().intercom).toBe(false)
    const one=signal([4,1,2],'study','light')
    const two=signal([4,1,2],'study','concrete')
    expect(two.crossed).toBeGreaterThanOrEqual(2)
    expect(two.dbm).toBeLessThan(one.dbm)
  })
  it('keeps street runoff, infiltration, pit storage and basement overflow in balance',()=>{
    expect(Object.values(catchment).reduce((a,b)=>a+b,0)).toBe(140*132)
    const o=options()
    for(const [rain,drain,porous,pumps] of [[15,1,.88,2],[80,1,1,2],[165,.25,.2,1],[190,.6,.22,0],[90,0,.6,2]]){
      Object.assign(o,{rain,drain,porous,pumps})
      const s=stormStart()
      for(let i=0;i<4000;i++) stormStep(s,o,true,.25)
      expect(Math.abs(stormBalance(s))).toBeLessThan(1e-5)
      expect(s.sump).toBeLessThanOrEqual(SUMP_L)
      expect(s.sump).toBeGreaterThanOrEqual(0)
      expect(s.bay).toBeGreaterThanOrEqual(0)
      if(!pumps) expect(s.bay).toBeGreaterThan(0)
      expect(s.fall).toBeCloseTo(runoff(o).rain*STORM_SECONDS)
      expect(streetDepth(s)).toBeLessThanOrEqual(120)
      expect(bayDepth(s)).toBeLessThan(90)
    }
  })
})
