import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { choices, notes, story, timeline } from './copy'
import {
  beats, carrierPeriod, ceiling, chapter, cuttable, cycleSeconds, defaultCut, endpoints, enter, hoursPerSecond, itinerary,
  neutral, nutrients, oxidation, phaseIndex, readVisit, reference, roundHour, route, sample, stillVisit, transport, writeVisit,
} from './model'

describe('a bite from any entry point', () => {
  it('covers the journey with no missing labels, choices or stranded branches', () => {
    expect(new Set(beats).size).toBe(beats.length)
    expect(beats[0]).toBe('meal')
    expect(beats.at(-1)).toBe('breath')
    expect(new Set(beats.map(id=>chapter[id])).size).toBe(5)
    for (const beat of beats) {
      expect(story[beat].title.length).toBeGreaterThan(0)
      expect(story[beat].seconds).toBeGreaterThanOrEqual(6)
    }
    for (const nutrient of nutrients) {
      expect(choices[nutrient].food).toBeTruthy()
      for (const key of endpoints[nutrient]) expect(notes[key].line).toBeTruthy()
    }
  })
  it('preserves the food and rest setting across detours, clearing the old shot', () => {
    const before = readVisit({step:'fates',food:'fat',active:'1',h:'11',tried:'1',play:'0',yaw:'1.41',zoom:'1.85'})
    for (const beat of beats) {
      const after = enter(before,beat)
      expect(after).toMatchObject({beat,pick:'fat',exercise:true,playing:true,tried:false,hours:0,running:false,
        view:neutral(),open:defaultCut(beat),at:0,clock:0})
      expect(cuttable(beat) || !after.open).toBe(true)
      expect(sample(beat,after.pick)).toBe(beat==='colon'?'fibre':chapter[beat]==='carbon'?'starch':'fat')
    }
  })
  it('bounds incoming settings and refuses a false section on the meal', () => {
    expect(readVisit({step:'constructor',food:'__proto__',cut:'1',h:'99',active:'maybe',
      yaw:'NaN',zoom:'Infinity',pitch:'-9',at:'58',fast:'true'})).toEqual({
      beat:'meal', pick:'starch',open:false,hours:0,exercise:false,playing:true,at:0,clock:0,work:0,running:false,
      tried:false,view:{yaw:0,zoom:1,pitch:-1.25},
    })
    expect(readVisit({step:'fates',h:'24.4',fast:'1'})).toMatchObject({hours:24,running:false})
    expect(readVisit({step:'fates',h:'6.42',fast:'1'})).toMatchObject({hours:6.5,running:true})
  })
  it('leaves the tracked carbon visible when opening a still scene', () => {
    const v = readVisit({step:'cell'})
    expect(stillVisit(v,false)).toBe(v)
    const c = oxidation(stillVisit(v,true).at)
    expect(c.visible).toBe(1)
    expect(c.groupSizes).toEqual([6])
    expect(stillVisit(enter(v,'breath'),true).at).toBeGreaterThan(1.83)
    const pause = readVisit({step:'cell',play:'0',at:'6.2'})
    expect(stillVisit(pause,true)).toBe(pause)
    expect(stillVisit(readVisit({step:'fates',fast:'1',h:'4'}),true)).toMatchObject({running:false,playing:false,hours:4})
  })
  it('round-trips paused, rotated, sectioned and time-lapse links', () => {
    for (const beat of beats) for (const food of nutrients) {
      const visit = readVisit({step:beat,food,h:'4.5',cut:'0',active:'1',play:'0',tried:'1',fast:'1',
        clock:'82.45',at:'7.312',work:'2.1',yaw:'1.4912',pitch:'0.16',zoom:'2.18',hold:'1.6278'})
      const code = encodeShareState(writeVisit(visit))
      expect(code.length).toBeLessThan(600)
      expect(readVisit(decodeShareState(code))).toEqual(visit)
    }
  })
})

describe('the diagram is qualitative', () => {
  it('keeps the colon on its own timeline and never accelerates digestion with exercise', () => {
    expect(ceiling/hoursPerSecond).toBe(12)
    expect(roundHour(-3)).toBe(0)
    expect(roundHour(24.1)).toBe(24)
    for(const choice of nutrients) {
      const phases = new Set<number>()
      for(let h=0;h<=ceiling;h+=.5) {
        const index = phaseIndex(choice,h)
        phases.add(index)
        expect(route(choice,h,false)).toBe(itinerary[choice][index])
        const active = route(choice,h,true)
        expect(timeline[active]).toBeTruthy()
        if (choice==='protein' || choice==='fibre' || index!==2) expect(active).toBe(route(choice,h,false))
        else expect(active).toBe('demand')
      }
      expect([...phases]).toEqual([0,1,2,3])
    }
    expect(route('fibre',4,false)).toBe('residue')
    expect(route('fibre',10,true)).toBe('ferment')
    expect(route('protein',22,false)).toBe('urea')
    expect(route('fat',2,true)).toBe('lymph')
  })
  it('takes glucose through a carrier without opening a through-channel', () => {
    for(let frame=0;frame<carrierPeriod*60;frame++) {
      const {outside,inside,receive,release}=transport(frame/60)
      expect(outside*inside).toBe(0)
      if (receive>0 && receive<1) expect(outside).toBe(1)
      if (release>0 && release<1) expect(inside).toBe(1)
      expect(receive).toBeGreaterThanOrEqual(release)
    }
    expect(transport(3.24)).toMatchObject({outside:0,inside:0,receive:1,release:0,phase:1})
    expect(transport(4.5)).toMatchObject({phase:2,inside:1})
    expect(transport(carrierPeriod)).toEqual(transport(0))
  })
  it('counts carbon atoms before, during and after the illustrated decarboxylation', () => {
    const {glucoseC, pyruvateC, acetylC, carbonDioxideC} = reference
    expect(oxidation(0).groupSizes).toEqual([glucoseC])
    expect(oxidation(4).groupSizes).toEqual([pyruvateC,pyruvateC])
    expect(oxidation(7).groupSizes).toEqual([pyruvateC,acetylC,carbonDioxideC])
    for(let frame=0;frame<cycleSeconds*60;frame++) {
      const o = oxidation(frame/60)
      expect(o.groupSizes.reduce((a,b)=>a+b,0)).toBe(glucoseC)
      if(o.exit>0) expect(o.enter).toBe(1)
      if(o.enter>0) expect(o.split).toBe(1)
    }
    expect(oxidation(cycleSeconds)).toEqual(oxidation(0))
  })
})
