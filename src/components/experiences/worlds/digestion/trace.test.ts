import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { defaultCut, neutral, oxidation, readVisit, writeVisit } from './model'
import {
  advanceTrace, changes, clueAt, enterTrace, frameAt, isReturning, journey, lastChange, lastSecond,
  moleculeAt, offset, reaction, readTrace, shotAt, stepAlong, tenth, tracePanel, traceTimes, verdict, writeTrace,
} from './trace'
import { clues, results, traceCopy, traceTranslator } from './trace-copy'

describe('one tagged carbon • compressed playback', () => {
  it('gives every control, clue and outcome both languages, including the spoken text', () => {
    const zh = traceTranslator('zh', x => x)
    const en = traceTranslator('en', x => x.toUpperCase())
    expect(en('story')).toBe('STORY')
    for (const word of [...Object.values(traceCopy), ...Object.values(clues).flat(), ...Object.values(results).flat()]) {
      expect(zh(word)).toMatch(/\p{Script=Han}/u)
      expect(en(word)).toMatch(/[a-zA-Z]/)
      expect(en(word)).not.toMatch(/\p{Script=Han}/u)
    }
  })

  it('switches the camera layout as soon as playback starts, before the first tenth', () => {
    const start = { time:0, pace:1 } as const
    expect(tracePanel(start,false)).toBe('choose')
    expect(tracePanel(start,true)).toBe('clue')
    expect(tracePanel({...start,time:.1},true)).toBe('clue')
    expect(tracePanel({...start,mark:0},false)).toBe('result')
    expect(tracePanel({...start,mark:0,dismissed:true},false)).toBe('review')
    expect(tracePanel({...start,mark:28,time:25,preview:true},true)).toBe('result')
    expect(tracePanel({...start,mark:28,time:28},true)).toBe('review')
  })

  it('covers every tenth forward and backward, bypassing the colon and the fate comparison', () => {
    const stops = new Set<string>()
    for (let i=0; i<=lastSecond*10; i++) {
      const t = i/10
      const frame = shotAt(t)
      expect(frame.clock).toBe(frame.at)
      expect(Number.isFinite(frame.at) && frame.at >= 0).toBe(true)
      expect(frame.work).toBe(0)
      stops.add(frame.beat)
      for (const locale of ['zh', 'en'] as const) {
        expect(clues[clueAt(t)][1][locale].length).toBeGreaterThan(8)
        expect(results[verdict(t)][1][locale].length).toBeGreaterThan(8)
      }
    }
    expect([...stops]).toEqual(['meal','mouth','swallow','stomach','intestine','villus','blood','uptake','cell','breath'])
    expect(journey[0][0]).toBe(0)
    for (let i=1; i<journey.length; i++) {
      const [start, end, set, at, until] = journey[i]
      expect(end).toBeGreaterThan(start)
      expect(until).toBeGreaterThan(at)
      expect(journey[i-1][1]).toBe(start)
      if (journey[i-1][2] === set) expect(journey[i-1][4]).toBeCloseTo(at)
    }
    expect(journey.at(-1)?.[1]).toBe(lastSecond)
  })
  it('uses the actual reaction interval from the existing cellular animation', () => {
    expect(oxidation(shotAt(reaction.start).at).release).toBeCloseTo(0)
    expect(oxidation(shotAt(reaction.end).at).release).toBeCloseTo(1)
    for (let i=200;i<310;i++) {
      const t = i/10
      const {groupSizes, visible} = oxidation(shotAt(t).at)
      expect(visible).toBeCloseTo(1)
      const groups = moleculeAt(t) === 'glucose' ? [6] : moleculeAt(t) === 'pyruvate' ? [3,3] : [3,2,1]
      expect(groupSizes).toEqual(groups)
      expect(groupSizes.reduce((a,b)=>a+b,0)).toBe(6)
      expect(verdict(t)==='formed').toBe(t>=25 && t<=29)
    }
    expect(verdict(24.9)).toBe('intact')
    expect(verdict(29.1)).toBe('carried')
    expect(offset(24.9)).toBe(-.1)
    expect(offset(29.1)).toBe(.1)
    expect(offset(8.9)).toBe(-16.1)
    expect(offset(38.5)).toBe(9.5)
    expect(offset(reaction.example)).toBe(0)
  })
  it('distinguishes digestion, first release, transport and reconversion in the lungs', () => {
    const samples = [0,7.8,8.9,11.8,14.5,18.2,20.9,24,28,31.5,33.6,35.6,38.5,42]
    expect(samples.map(moleculeAt)).toEqual([
      'starch','starch','glucose','glucose','glucose','glucose','glucose','pyruvate','gas','gas','bicarbonate','bicarbonate','gas','gas',
    ])
    expect(samples.filter(isReturning)).toEqual([31.5,33.6])
    expect(samples.map(verdict)).toEqual([
      'early','early','early','early','early','early','early','intact','formed','carried','bicarbonate','bicarbonate','again','again',
    ])
    for (let i=310; i<=420; i++) {
      const t = i/10
      expect(verdict(t)==='bicarbonate').toBe(moleculeAt(t)==='bicarbonate')
      expect(verdict(t)==='again').toBe(t >= 36.5)
    }
    expect(samples.map(clueAt)).toEqual([
      'meal','intestine','intestine','villus','blood','uptake','sugar','trio','release','vein','return','capillary','exchange','air',
    ])
  })
  it('can be solved in stills and traced back from the exhalation without timing a tap', () => {
    let t = 0
    for (const at of traceTimes.slice(1)) expect(t=stepAlong(t,1)).toBe(at)
    expect(stepAlong(t,1)).toBe(lastSecond)
    for (const at of traceTimes.slice(0,-1).reverse()) expect(t=stepAlong(t,-1)).toBe(at)
    expect(stepAlong(t,-1)).toBe(0)
    t = lastSecond
    for (const at of [...changes].reverse()) expect(t=lastChange(t)).toBe(at)
    expect(lastChange(t)).toBe(0)
    expect(lastChange(lastChange(lastChange(42)))).toBe(reaction.example)
    expect(stepAlong(24,1)).toBe(reaction.example)
    expect(lastChange(33.6)).toBe(reaction.example)
  })
})

describe('carbon sharing and old links', () => {
  it('does not intercept an existing visit or change an earlier choice', () => {
    const packed = 'step:fates,food:fibre,active:1,play:0,h:18,fast:1,tried:1'
    const incoming = decodeShareState(packed)
    expect(readTrace(incoming)).toBeUndefined()
    const v = readVisit(incoming), snapshot = writeVisit(v)
    const trace = enterTrace(v,{time:28,pace:.5})
    expect(trace).toMatchObject({beat:'cell',pick:'starch',exercise:false,playing:false,running:false,hours:0,focus:null})
    expect(writeVisit(v)).toEqual(snapshot)
  })
  it('keeps the illustrated and text-only clocks bounded at slow speed, interruptions and the end', () => {
    const v = readVisit({step:'cell'})
    const t = {time:24, pace:.5 as const}
    expect(advanceTrace(v,t,24,.1).trace.time).toBeCloseTo(24.05)
    expect(advanceTrace(v,t,24,20).trace.time).toBeCloseTo(24.06)
    expect(advanceTrace(v,t,24,-.1).trace.time).toBe(24)
    const preview = { ...t, preview:true, mark:28, demo:true }
    expect(advanceTrace(v,preview,27.97,.1)).toMatchObject({
      playing:false, beat:'cell', trace:{time:28,mark:28,demo:true,preview:false},
    })
    const toLung = advanceTrace(v,{...t,pace:2},34.9,.1)
    expect(toLung.beat).toBe('breath')
    expect(toLung.trace.mark).toBeUndefined()
    expect(advanceTrace(v,t,41.99,.1)).toMatchObject({ playing:false, beat:'breath', trace:{ time:42 } })
  })
  it('preserves the section on a retry and resets a moved camera on a new lens', () => {
    const visit = readVisit({step:'cell',cut:'0',zoom:'2.1',pitch:'0.81',yaw:'1.7'})
    expect(frameAt(visit,26)).toMatchObject({open:false,view:visit.view})
    expect(frameAt(visit,26,true)).toMatchObject({open:defaultCut('cell'),view:neutral()})
    expect(frameAt(visit,38.5)).toMatchObject({open:true,view:neutral()})
  })
  it('round-trips an unmarked frame, an actual mark and a demonstration separately', () => {
    const v = readVisit({step:'cell',play:'0',cut:'0',at:'222',yaw:'1.545',zoom:'2'})
    for (const extra of [{},{mark:8.9},{mark:28},{mark:28,demo:true}]) {
      const trace = {time:28,pace:2 as const,...extra}
      const link = encodeShareState(writeTrace(v,trace))
      expect(link.length).toBeLessThan(110)
      expect(link).not.toContain('at:')
      const open = readTrace(decodeShareState(link))
      expect(open).toMatchObject({beat:'cell',playing:false,open:false,view:v.view})
      expect(open?.trace).toEqual('mark' in trace && !('demo' in trace) ? {...trace,received:true} : trace)
      expect(open?.at).toBeCloseTo(shotAt(28).at)
    }
  })
  it('drops bad mark data, clamps time, and never awards a mark for reaching the end', () => {
    for (const mark of ['-1','NaN','43','Infinity','', 'null']) {
      expect(readTrace({step:'trace',t:'9999',pace:'4',mark})?.trace).toEqual({time:42,pace:1})
    }
    expect(readTrace({step:'trace',t:'-1',mark:'0',pace:'0.5'})?.trace).toEqual({time:0,mark:0,pace:.5,received:true})
    expect(readTrace({step:'trace',demo:'1',mark:'0'})?.trace).toEqual({time:0,pace:1,demo:true,mark:28})
    expect(tenth(NaN)).toBe(0)
    expect(tenth(1.28)).toBe(1.3)
  })
})
