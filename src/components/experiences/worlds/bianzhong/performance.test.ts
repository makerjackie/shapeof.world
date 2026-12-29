import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { ANCHOR, GROUPS, RACK, SEATS } from './layout'
import {
  BELL, FACE, HZ, SIDE, START_CENTS, circularPoint, circularRadius, filedPair,
  grind, intensity, rim, roundPair, shape,
} from './model'
import { ACTS, LIMIT, Take, keyOf, pack, place, readTurn, share, start, unpack, type Turn } from './performance'
import { CALL, CHIMES, PLAYABLE, SWEEP } from './register'
import { impulse, partials } from './sound'

describe('change of section',()=>{
  it('pushes the tips in and levels the whole rim without collapsing the wall',()=>{
    let previous=1
    for (let j=0;j<=10;j++) {
      const q=j/10
      const tip=rim(Math.PI/2,q)[0]
      expect(tip).toBeLessThan(previous)
      previous=tip
      for (let i=0;i<24;i++) {
        const a=i*Math.PI/12
        const [x,y,z]=rim(a,q)
        const [u,,w]=rim(a,q,0,-BELL.thickness)
        expect(Math.hypot(x,z)-Math.hypot(u,w)).toBeGreaterThan(.0185)
        if (q===1) {
          expect(y).toBeCloseTo(.1,8)
          expect(Math.hypot(x,z)).toBeCloseTo(circularRadius(0),9)
          expect(circularPoint(a,0)[0]).toBeCloseTo(x,8)
        }
      }
    }
    const [a,b]=BELL.mouth.map(n=>n/2)
    const R=(a*a+b*b)/(2*b)
    expect(2*Math.PI*circularRadius(0)).toBeCloseTo(4*R*Math.asin(a/R),8)
  })

  it('brings the whole spectrum together continuously',()=>{
    let previous=Infinity
    for (let i=0;i<=20;i++) {
      const {face,side}=roundPair(HZ,i/20)
      expect(side-face).toBeLessThan(previous)
      expect(face*side).toBeCloseTo(HZ.face*HZ.side,6)
      previous=side-face
    }
    const a=partials(FACE,HZ,1), b=partials(SIDE,HZ,1)
    for (let i=0;i<a.length;i++) {
      expect(a[i][0]).toBe(a[i^1][0])
      expect(a[i][1]).toBe(a[i^1][1])
      expect(a[i][2]).toBeCloseTo(b[i][2],9)
    }
  })

  it('sustains the same tone at both points long after the original has faded',()=>{
    const rate=24000
    const strength=(x:Float32Array)=>{
      let sum=0
      for (let i=3*rate;i<3.35*rate;i++) sum+=x[i]*x[i]
      return Math.sqrt(sum/(.35*rate))
    }
    const centre=impulse(FACE,rate,{round:1}), side=impulse(SIDE,rate,{round:1})
    expect(strength(centre)).toBeGreaterThan(15*strength(impulse(FACE,rate)))
    expect(strength(side)).toBeCloseTo(strength(centre),7)
    expect(centre.at(-1)).toBeCloseTo(0,6)
    let max=0
    for (let i=0;i<centre.length;i++) max=Math.max(max,Math.abs(centre[i]-side[i]))
    expect(max).toBeLessThan(1e-6)
  })

  it('picks a side-mode node behind the face, and removes stock in one direction only',()=>{
    expect(shape(SIDE,Math.PI)).toBeCloseTo(0,10)
    expect(shape(FACE,Math.PI)).toBe(1)
    expect(filedPair(0)).toEqual(HZ)
    let cents=START_CENTS
    for(let i=0;i<6;i++){
      const before=filedPair(cents)
      cents=grind(cents,7)
      const after=filedPair(cents)
      expect(before.face-after.face).toBeGreaterThan(5*(before.side-after.side))
      expect(before.side).toBeGreaterThan(after.side)
    }
    expect(cents).toBe(0)
    expect(grind(2,10)).toBe(0)
    expect(grind(0,4)).toBe(-4)
    expect(grind(-4,6)).toBe(-4)
  })

  it('uses pressure where real, otherwise the speed of the tap',()=>{
    expect(intensity(.5,16)).toBeGreaterThan(3*intensity(.5,520))
    expect(intensity(.1,50)).toBeLessThan(intensity(.7,50))
    expect(intensity(1,5)).toBe(1)
  })
})

describe('the rack and score',()=>{
  it('hangs all 65 once, including the flat-lipped bo between the bass groups',()=>{
    expect(RACK).toMatchObject({length:7.48,depth:3.35,height:2.73})
    expect(GROUPS.map(g=>g[5].length)).toEqual([6,6,7,11,12,10,3,10])
    expect(SEATS.filter(s=>s.style==='niu')).toHaveLength(19)
    expect(SEATS.filter(s=>s.style==='bo').map(s=>s.row)).toEqual([61])
    expect(SEATS.filter(s=>!!s.lean)).toHaveLength(45)
    expect(SEATS.map(s=>s.row)).toEqual(CHIMES.map(s=>s.row))
    expect(ANCHOR.row).toEqual(50)
    expect(ANCHOR.h*1000).toBe(BELL.bodyMm)
    expect(CHIMES[49]).toMatchObject(HZ)
    for (const s of SEATS) {
      expect(s.y).toBeGreaterThan(s.row<=19?2.217:s.row<=52?1.38:.06)
      expect(s.y+s.h).toBeLessThan(s.jaw)
    }
  })

  it('lights each instrument once in order and spans more than five octaves',()=>{
    expect(new Set(SWEEP.map(s=>s.bell.row)).size).toBe(65)
    const hz=SWEEP.map(s=>s.bell[s.strike])
    expect(hz).toEqual([...hz].sort((a,b)=>a-b))
    expect(hz[0]).toBe(65.1)
    expect(hz.at(-1)).toBe(2339)
    expect(Math.log2(hz.at(-1)!/hz[0])).toBeCloseTo(5.167,2)
    for (const b of CHIMES) {
      expect(b.face).toBeLessThan(b.side)
      expect(partials(FACE,b)[0][0]).toBeCloseTo(b.face,7)
      expect(partials(SIDE,b)[1][0]).toBeCloseTo(b.side,7)
    }
  })

  it('maps two rows of keys to ten measured sounds and leaves the call unresolved',()=>{
    expect(PLAYABLE.map(b=>b.row)).toEqual([48,49,50,51,52])
    expect(PLAYABLE.map(b=>b.face)).toEqual([320.3,285.3,257.7,217.3,192.4])
    expect(PLAYABLE.map(b=>b.side)).toEqual([382.7,344.8,306.2,273.4,244.4])
    const keys=[...'AQSWDEFRGT'].map(c=>keyOf('Key'+c))
    expect(keys).toEqual([0,1,2,3,4,5,6,7,8,9])
    expect(place(keyOf('KeyD'))).toBe(FACE)
    expect(place(keyOf('KeyE'))).toBe(SIDE)
    expect(keyOf('KeyZ')).toBe(-1)
    expect(CALL.at(-1)!.ms).toBeGreaterThanOrEqual(8000)
    expect(CALL.at(-1)!.ms).toBeLessThanOrEqual(12000)
    expect(new Set(CALL.map(n=>n.key)).size).toBe(5)
  })
})

describe('link to a moment or performance',()=>{
  it('restores each act and the facts that can be changed there',()=>{
    for(const act of ACTS) {
      const t: Turn = {...start(act),cents:-7,stone:.781,round:.65,compared:true,heard:3,struck:SIDE,opened:812}
      const state=decodeShareState(encodeShareState(share(t,[])))
      const r=readTurn(state)
      expect(r.act).toBe(act)
      if(act==='round')expect(r).toMatchObject({round:.65,compared:true,heard:3,struck:SIDE})
      if(act==='tune')expect(r).toMatchObject({cents:-7,stone:.781})
      if(act==='cast')expect(r.opened).not.toBeNull()
    }
  })

  it('takes up to 120 timed notes through the actual URL codec without dropping the end',()=>{
    const notes=Array.from({length:LIMIT+3},(_,i)=>({key:i%10,ms:i*732.39,force:.15+(i%11)/12}))
    const packed=encodeShareState(share(start('play'),notes))
    expect(packed.length).toBeGreaterThan(480)
    expect(packed.length).toBeLessThan(600)
    const restored=unpack(decodeShareState(packed))
    expect(restored).toHaveLength(LIMIT)
    restored.forEach((n,i)=>{
      expect(n.key).toBe(notes[i].key)
      expect(Math.abs(n.ms-notes[i].ms)).toBeLessThanOrEqual(2.5)
      expect(Math.abs(n.force-notes[i].force)).toBeLessThan(.008)
    })
    expect(pack(restored)).toEqual(pack(notes))
  })

  it('rejects truncated notes and impossible keys without changing the visit',()=>{
    for (const data of ['321','AB%a','000-','zzzz','0000','f'.repeat(65)])expect(unpack({n0:data})).toEqual([])
    expect(readTurn({step:'bad'})).toEqual(start('hear'))
    expect(readTurn({step:'round',round:'2'}).round).toBe(1)
    expect(readTurn({step:'tune',cents:'NaN'}).cents).toBe(START_CENTS)
  })
})

describe('answering a player',()=>{
  it('echoes the newest phrase only and preserves all of the original strikes in the link',()=>{
    const take=new Take()
    expect(take.pending).toBe(0)
    take.append(4,.6,123)
    expect(take.pending).toBe(1)
    take.append(2,.8,567)
    expect(take.pending).toBe(2)
    const first=take.finish()
    expect(take.pending).toBe(0)
    expect(first).toEqual([{key:4,ms:0,force:.6},{key:2,ms:444,force:.8}])
    expect(take.finish()).toEqual([])
    take.append(1,.531,8533)
    take.append(9,.922,8958)
    expect(take.finish()).toEqual([{key:1,force:.531,ms:0},{key:9,force:.922,ms:425}])
    // The recorded gap excludes the time spent waiting for a reply.
    expect(take.notes.map(n=>n.ms)).toEqual([0,444,1314,1739])
    const restored=new Take(unpack(decodeShareState(encodeShareState(pack(take.notes)))))
    expect(restored.notes.map(n=>n.key)).toEqual([4,2,1,9])
    expect(restored.finish()).toEqual([])
    restored.append(6,.614,0)
    expect(restored.finish()).toEqual([{key:6,force:.614,ms:0}])
  })

  it('retains simultaneous touches and stops appending at the 120-note limit',()=>{
    const take=new Take()
    for(let i=0;i<LIMIT;i++) expect(take.append(i%10,.8,50*Math.floor(i/2))).toBe(true)
    expect(take.append(5,1,9387)).toBe(false)
    expect(take.notes[0].ms).toBe(take.notes[1].ms)
    expect(take.finish()).toHaveLength(LIMIT)
    expect(take.finish()).toEqual([])
  })
})
