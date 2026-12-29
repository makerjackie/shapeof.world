import { expect, it } from 'vitest'
import { EVENTS, flight, SHIELD, SIDES } from './model'
import { arm, boom, boomStages, boomStart, cassette, fabric, filmPoint, foldRow, onTray, pallet, PIVOT, sleeve, sleeveLength, wound } from './sunshield'

it('carries the stack on rigid front and rear pallets and telescopes on the two opposite sides', () => {
  const parked = flight(0)
  for (const end of SIDES) {
    let last = 0
    for (let i=0;i<=80;i++) {
      const f = flight(i/80), p = pallet(end,f)
      const [,y,z] = onTray(p,0,0,p.length)
      expect(p.length).toBe(pallet(end,parked).length)
      expect(Math.hypot(p.root-PIVOT,p.y+.144)).toBeCloseTo(arm,10)
      expect(Math.hypot(y-p.y,z-end*p.root)).toBeCloseTo(p.length,10)
      expect(end*boom(end,f)).toBeGreaterThanOrEqual(last)
      last = end*boom(end,f)
    }
  }
})

it('finishes winding each cover before its side of the stack leaves the bed', () => {
  const released = flight(.457), firstArm = flight(.551)
  for (const end of SIDES) {
    expect(wound(end,1,released)).toBeGreaterThan(0)
    expect(wound(end,1,released)).toBeLessThan(1)
    expect(wound(end,1,firstArm)).toBe(1)
    expect(wound(end,-1,firstArm)).toBeLessThan(1)
    for (const side of SIDES) for (let i=0;i<=190;i++) {
      const f=flight(.411+.224*i/190)
      if (Math.abs(boom(side,f))>boomStart) expect(wound(end,side,f)).toBe(1)
    }
  }
})

it('keeps the four fabric quadrants joined throughout spreading and tensioning', () => {
  let jump=0
  for (const [,a,b] of EVENTS.slice(2,14)) for(const t of [a,(a+b)/2,b]) {
    const f=flight(t)
    for(let l=0;l<5;l++) for(const side of SIDES) {
      const p=pallet(side,f)
      const first=fabric(side,p,l,f), across=fabric(side===1?-1:1,p,l,f)
      const opposite=fabric(side,pallet(side===1?-1:1,f),l,f)
      for(let i=0;i<=24;i++) {
        const v=i/24, row=foldRow(first,v)
        if(row.minX===0) {
          const a=filmPoint(row,0), b=filmPoint(foldRow(across,v),0)
          jump=Math.max(jump, Math.abs(a[1]-b[1]), Math.abs(a[2]-b[2]))
        }
        const a=filmPoint(foldRow(first,0),v), b=filmPoint(foldRow(opposite,0),v)
        jump=Math.max(jump,Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))
      }
    }
  }
  expect(jump).toBeLessThan(1e-9)
})

it('keeps the hot layer below the next one, including halfway through each pull', () => {
  let minimum=Infinity
  for (const [,a,b] of EVENTS.slice(2,14)) for(const q of [0,.25,.5,.75,1]) {
    const f=flight(a+(b-a)*q)
    for(const end of SIDES) for(const side of SIDES) for(let l=0;l<4;l++) {
      const p=pallet(end,f)
      const lower=fabric(side,p,l,f), upper=fabric(side,p,l+1,f)
      for(let j=0;j<=25;j++) {
        const high=foldRow(upper,j/25)
        const low=foldRow(lower,high.s/(p.root+lower.reach))
        // Match in physical coordinates. The clamped sheets are shorter,
        // so equal UVs do not in general select the same point on the bed.
        for(let i=0;i<=22;i++) {
          const [x,y,z]=filmPoint(high,i/22)
          const u=(Math.abs(x)-low.minX)/(low.maxX-low.minX)
          if(u<0 || u>1) continue
          const [,y0,z0]=filmPoint(low,u)
          const gap=(y-y0)*low.cos-end*(z-z0)*low.sin
          minimum=Math.min(minimum,gap)
        }
      }
    }
  }
  expect(minimum).toBeGreaterThan(.009)
})

it('reaches the published size with small hub gaps and a flared rim', () => {
  const f=flight(1)
  const tip=(end: -1|1, layer: number, v: number, u: number) =>
    filmPoint(foldRow(fabric(1,pallet(end,f),layer,f),v),u)
  expect(SHIELD.layers).toBe(5)
  expect(tip(1,0,0,1)[0]*2).toBeCloseTo(14.162,8)
  expect(tip(1,0,1,1)[2]-tip(-1,0,1,1)[2]).toBeCloseTo(21.197,8)
  for(let l=1;l<5;l++) {
    const hub=tip(1,l,0,0)[1]-tip(1,l-1,0,0)[1]
    expect(hub).toBeGreaterThan(.0254)
    expect(hub).toBeLessThan(.0508)
    expect(tip(1,l,1,0)[1]-tip(1,l-1,1,0)[1]).toBeCloseTo(.254,8)
    expect(tip(1,l,0,1)[0]).toBeLessThan(tip(1,l-1,0,1)[0])
  }
})

it('keeps the telescoping stages inside their bores and engaged with the preceding sleeve', () => {
  for(const side of SIDES) for(let j=0;j<=100;j++) {
    const reach = Math.abs(boom(side, flight(.457 + .178*j/100)))
    let previous = cassette
    for (let i=0;i<boomStages;i++) {
      const current = sleeve(i, reach)
      expect(current.end-current.start).toBeCloseTo(sleeveLength,9)
      expect(current.start).toBeGreaterThan(cassette.start)
      expect(previous.end-current.start).toBeGreaterThan(.0619)
      expect(current.end-.032).toBeGreaterThan(previous.end)
      expect(current.radius+.006).toBeLessThan(previous.radius-.004)
      previous = current
    }
    expect(previous.end).toBeCloseTo(reach-.069,9)
  }
})
