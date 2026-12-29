import { describe, expect, it } from 'vitest'
import { balanceWh, DEMO_INPUT, frameAt, HILL, HZ, runDescent } from '~/lib/drive-compare'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import {
  brake, compareHill, cueBraking, demoHill, hillShare, lastAttempt, lateFrames, readHillStep, resetHill,
  restoreHill, returnToFirst, seekHill, swapPack, toggleHill,
} from './hill'
import { advance, publish, restore, start, type Visit } from './tour'

const fresh = () => resetHill(start('brake'))
const load = (v: Visit) => restoreHill(start('brake'), decodeShareState(encodeShareState(hillShare(v))))
const elapsed = (v: Visit, seconds: number, fps: number) => {
  for (let i = 0; i < fps * seconds; i++) advance(v, 1 / fps)
}

describe('downhill controls', () => {
  it('validates hill entry without capturing older steps or accepting malformed decisions', () => {
    expect(readHillStep({})).toBe('')
    for (const step of ['descent','compare']) expect(readHillStep({ step })).toBe(step)
    for (const step of ['brake','plug','car','COMPARE','constructor','compare,brake']) {
      expect(readHillStep({ step })).toBe('')
    }
    for (const p of ['', '25', '0x999-26', '~z', '68-NaN', '26'.repeat(33)]) {
      const v = restoreHill(start('brake'), { step:'descent', p, at:'14.2', recoveredWh:'900' })
      expect(v.hill!.source).toBe('ready')
      expect(v.hill!.frame.metres).toBe(0)
      expect(v.hill!.first).toBeUndefined()
      expect(v.tried).toBe(false)
    }
    const coast = restoreHill(start('brake'), { step:'descent', p:'0' })
    expect(coast.hill!.source).toBe('link')
    expect(coast.hill!.frame.result).toBe('past')
    expect(coast.hill!.frame.recoveredWh).toBe(0)
  })

  it('only downgrades on consecutive slow frames and clears on a suspended clock', () => {
    const count = (intervals:number[]) => intervals.reduce(lateFrames,0)
    expect(count([.25,.016,.13,.25])).toBe(2)
    expect(count([.25,.18,0,.25])).toBe(1)
    expect(count([.25,.2,NaN])).toBe(0)
    expect(count([.125,.2,.25])).toBe(3)
    expect(count(Array(80).fill(1/12))).toBe(0)
  })

  it('waits at the top and keeps show and shown distinct from a real attempt', () => {
    const v = fresh(), h = v.hill!
    elapsed(v, 30, 30)
    expect(h.source).toBe('ready')
    expect(v.tried).toBe(false)
    expect(v.travel).toBe(0)
    demoHill(v, false)
    expect(h.source).toBe('demo')
    expect(v.tried).toBe(true)
    advance(v, 4)
    demoHill(v, false)
    expect(h.frame.time).toBe(4)
    advance(v, 30)
    expect(h.frame).toEqual(runDescent().last)
    expect(v.paused).toBe(true)
    compareHill(v, false)
    expect(h.first!.last.metres).toBe(h.second!.last.metres)
    expect(h.frame.time).toBe(0)
    expect(h.near).toBe(true)
    brake(v, .88)
    expect(h.source).toBe('demo')
    expect(h.inputs).toEqual(DEMO_INPUT)
  })

  it('keeps the same samples and stop at 15, 60 and 120 fps, half speed and through a pause', () => {
    for (const fps of [15, 60, 120]) {
      const v = fresh(), h = v.hill!
      toggleHill(v, false)
      elapsed(v, 2, fps)
      toggleHill(v, false)
      const x = v.travel
      elapsed(v, 5, fps)
      expect(v.travel).toBe(x)
      h.slow = true
      toggleHill(v, false)
      elapsed(v, 2, fps)
      brake(v, .42)
      expect(h.frame.pedal).toBe(.42)
      expect(h.source).toBe('hand')
      expect(v.tried).toBe(true)
      demoHill(v, false)
      expect(h.live).toBeDefined()
      elapsed(v, 20, fps)
      expect(v.paused).toBe(true)
      expect(h.frame).toEqual(runDescent().last)
      expect(hillShare(v).p).toBe('0x27-42')
      const last = h.frame
      advance(v, 200)
      brake(v, 0)
      expect(h.frame).toBe(last)
      expect(load(v).hill!.frame).toEqual(last)
    }
  })

  it('checks a static choice on request and permits both misses and several successful choices', () => {
    for (const [input, result] of [[0,'past'],[.24,'late'],[.26,'parked'],[.28,'early'],[1,'early']] as const) {
      const v = fresh(), h = v.hill!
      brake(v, input, true)
      const x = h.prediction
      advance(v, 15)
      expect(v.travel).toBe(0)
      toggleHill(v, true)
      expect(h.frame.result).toBe(result)
      if (input) expect(x).toBe(h.frame.metres)
      else expect(x).toBeUndefined()
      expect(v.paused).toBe(true)
      const end = h.frame
      toggleHill(v, true)
      expect(h.frame.time).toBe(0)
      toggleHill(v, true)
      expect(h.frame).toEqual(end)
      compareHill(v, true)
      expect(h.frame.metres).toBe(end.metres)
      expect(h.frame.result).toBe(result)
      expect(h.frame.recoveredWh).toBeLessThanOrEqual(end.recoveredWh)
      expect(v.paused).toBe(true)
      resetHill(v, end)
      expect(v.hill!.previous).toBe(end)
      expect(v.car.recoveredWh).toBe(0)
      expect(v.tried).toBe(false)
    }
  })

  it('forecasts the next sample rather than braking retroactively between ticks', () => {
    for (const [delay,force,x] of [[2,.34,149.198907], [3,.42,149.232596]]) {
      for (let offset=0; offset<10; offset++) {
        const v = fresh(), h = v.hill!
        toggleHill(v,false)
        advance(v,delay-offset/HZ)
        toggleHill(v,false)
        const before = h.live!.view()
        brake(v,force)
        expect(h.prediction).toBeCloseTo(x,5)
        if (offset) expect(h.live!.view()).toEqual(before)
        toggleHill(v,false)
        advance(v,20)
        expect(h.prediction).toBe(h.frame.metres)
      }
    }
  })

  it('forecasts a stop before a pending release, and never promises a stop after the road ends', () => {
    const v = fresh(), h = v.hill!
    brake(v,1)
    advance(v,267/HZ)
    brake(v,0)
    expect(h.prediction).toBeDefined()
    advance(v,.1)
    expect(h.prediction).toBe(h.frame.metres)
    const other = fresh()
    brake(other,.26)
    expect(other.hill!.prediction).toBeDefined()
    advance(other,3.05)
    brake(other,0)
    expect(other.hill!.prediction).toBeUndefined()
    advance(other,20)
    expect(other.hill!.frame.result).toBe('past')
  })

  it('keeps the driver’s first car on retry and excludes a projected or pre-recorded result', () => {
    const v = fresh()
    demoHill(v, true)
    expect(lastAttempt(v.hill)).toBeUndefined()
    resetHill(v)
    brake(v, .24, true)
    compareHill(v, true)
    expect(lastAttempt(v.hill)).toBeUndefined()
    resetHill(v)
    brake(v, .26, true)
    toggleHill(v, true)
    const previous = lastAttempt(v.hill)!
    expect(previous.steady).toBe(.26)
    expect(previous.result).toBe('parked')
    expect(previous.recoveredWh).toBeCloseTo(129.33, 2)
    compareHill(v, true)
    expect(lastAttempt(v.hill)).toEqual(previous)
    expect(lastAttempt(load(v).hill)).toBeUndefined()
    resetHill(v, previous)
    toggleHill(v, false)
    advance(v, 2)
    brake(v, .34)
    advance(v, 18)
    const repeat = lastAttempt(v.hill)!
    expect(repeat.steady).toBeUndefined()
    expect(repeat.result).toBe('parked')
    expect(repeat.recoveredWh - previous.recoveredWh).toBeCloseTo(-27.48, 2)
  })

  it('supports a hand-off to a held control and an exact mid-run restart on a fresh link', () => {
    const v = fresh(), h = v.hill!
    brake(v, .26)
    advance(v, 1.5)
    brake(v, .32)
    advance(v, .51)
    const mid = load(v)
    expect(mid.hill!.source).toBe('link')
    expect(mid.hill!.frame).toEqual(h.frame)
    expect(mid.paused).toBe(true)
    compareHill(v, false)
    expect(h.source).toBe('held')
    expect(h.first!.last).toEqual(mid.hill!.first!.last)
    const a = h.first!, b = h.second!
    expect(h.near).toBe(true)
    for (const t of [1, 5, 0, 3, 2, 40, 4, 4, 3, 2, 1, 5, 40]) {
      seekHill(v, t)
      const chosen = h.frame
      expect(chosen).toBe(frameAt(b, t))
      swapPack(v)
      expect(h.frame).toBe(frameAt(a, t))
      expect(h.frame.metres).toBe(chosen.metres)
      expect(h.frame.car.wheelAngle).toBe(chosen.car.wheelAngle)
      expect(h.frame.pedal).toBe(chosen.pedal)
      expect(Math.abs(balanceWh(chosen).electricError)).toBeLessThan(1e-8)
      swapPack(v)
      expect(h.frame).toBe(chosen)
    }
    seekHill(v, 2 + 1 / HZ)
    v.detail = h.slow = true
    swapPack(v)
    v.view = { manual:true, yaw:-1, pitch:.3, zoom:1.4 }
    const restored = load(v)
    expect(restored.hill!.frame).toEqual(h.frame)
    expect(hillShare(restored)).toEqual(hillShare(v))
    expect(restored.tried).toBe(true)
  })

  it('does not reward pause-spam, unsampled changes, negative time or forged totals', () => {
    const v = fresh(), h = v.hill!
    brake(v, .26)
    advance(v, .04)
    for (let j=0;j<40;j++) {
      brake(v, j%2)
      toggleHill(v, false)
      advance(v, -5)
      advance(v, NaN)
      advance(v, 3)
      toggleHill(v, false)
    }
    expect(h.inputs).toEqual([.26])
    expect(h.frame.time).toBe(3/HZ)
    brake(v, .26)
    advance(v, 20)
    expect(h.frame).toEqual(runDescent([.26]).last)
    const hacked = restoreHill(start('brake'), {
      step:'compare', p:'100', speed:'0', travelled:'144', recoveredWh:'2000', soc:'1', mass:'0', grade:'0',
    })
    expect(hacked.hill!.frame).toEqual(runDescent([1],{soc:HILL.near}).last)
    expect(hacked.hill!.frame.result).toBe('early')
  })

  it('hands a new paused setting to the next sample of a guided finish', () => {
    const v = fresh(), h = v.hill!
    brake(v, .1)
    advance(v, 3/HZ)
    toggleHill(v, false)
    brake(v, .26)
    expect(h.frame.pedal).toBe(.1)
    const snapshot = load(v)
    expect(snapshot.hill!.frame).toEqual(h.frame)
    expect(hillShare(snapshot).p).toBe('10-26')
    compareHill(v, true)
    expect(h.first!.last).toEqual(runDescent([.1,.26]).last)
    returnToFirst(v)
    expect(v.paused).toBe(true)
    expect(h.second).toBeUndefined()
    expect(h.frame).toBe(h.first!.last)
    expect(v.car).toBe(h.frame.car)
    expect(v.travel).toBe(h.frame.metres)
  })

  it('displays exactly the same physics tick on a hand run and its review', () => {
    const hand = fresh(), review = restoreHill(start('brake'), { step:'compare', p:'26', near:'0', at:'0' })
    brake(hand, .26)
    toggleHill(review,false)
    for (let i=0; i<350; i++) {
      const dt = [.016, .024, .033, .015, .008, .026][i%6]
      advance(hand, dt)
      advance(review, dt)
      expect(hand.hill!.frame.time).toBe(review.hill!.frame.time)
      expect(hand.hill!.frame.recoveredWh).toBe(review.hill!.frame.recoveredWh)
      swapPack(review)
      expect(hand.hill!.frame.metres).toBe(review.hill!.frame.metres)
      swapPack(review)
    }
  })

  it('keeps the original level-road, full-charge brake experiment separate', () => {
    const old = restore({step:'brake', full:'1', speed:'100', soc:'1', done:'1', hold:'1'}, false)
    expect(old.hill).toBeUndefined()
    expect(publish(old).step).toBe('brake')
    expect(old.full).toBe(true)
    expect(old.car.soc).toBe(1)
    expect(old.grade).toBe(0)
  })
})

it('cues both guided runs at the first braking sample while preserving the original timeline',()=>{
  const v=fresh()
  demoHill(v,false)
  cueBraking(v)
  expect(v.hill!.frame.time).toBeCloseTo(3)
  expect(v.hill!.frame.pedal).toBe(.42)
  advance(v,1)
  expect(v.hill!.frame.recoveredWh).toBeGreaterThan(0)
  compareHill(v,false)
  cueBraking(v)
  expect(v.hill!.frame.time).toBeCloseTo(3)
  advance(v,1)
  expect(v.hill!.frame.recoveredWh).toBe(0)
  seekHill(v,1)
  expect(v.hill!.frame.pedal).toBe(0)
  const still=fresh()
  demoHill(still,true)
  cueBraking(still)
  expect(still.hill!.frame.result).toBe('parked')
})

it('replays new downhill attempts at 100% but keeps old shared pairs at 98%',()=>{
  const v=fresh()
  brake(v,.26)
  advance(v,20)
  compareHill(v,true)
  const h=v.hill!
  expect(h.first!.last.recoveredWh).toBeCloseTo(129.33,2)
  expect(h.second!.last).toEqual(runDescent([.26],{soc:1}).last)
  expect(h.second!.last.metres).toBe(h.first!.last.metres)
  expect(h.second!.last.frictionWh).toBeGreaterThan(h.first!.last.frictionWh)
  expect(h.second!.last.recoveredWh).toBe(0)
  expect(load(v).hill!.second!.last).toEqual(h.second!.last)
  for(const suffix of ['',',full:foo']) {
    const old=restoreHill(start('brake'),decodeShareState('step:compare,p:26'+suffix))
    expect(old.hill!.frame).toEqual(runDescent([.26],{soc:.98}).last)
    expect(load(old).hill!.frame).toEqual(old.hill!.frame)
  }
})
