import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { arrival, pack, Journey, stops, VIEWS, type Cue, type StepId } from './journey'
import { cutterRate, finaleTime, pushTime, travelTime } from './drive'

const scene = (step: StepId, calm = false) => {
  const cues: Cue[] = []
  const journey = new Journey(arrival({ step }), calm, (cue) => cues.push(cue))
  const run = (seconds: number) => {
    for (let f = 0; f < Math.round(seconds * 60); f++) journey.tick(1 / 60)
  }
  return { journey, run, cues }
}

describe('tunnel-shield gestures', () => {
  it('coasts with a limited angular velocity and comes to rest', () => {
    const { journey: j, run } = scene('bite')
    j.dragging = true
    for (let i = 0; i < 15; i++) {
      j.spin(-0.179)
      j.tick(1 / 60)
    }
    const atRelease = j.angle
    j.release()
    run(0.31)
    const speed = Math.abs(j.omega)
    expect(speed).toBeGreaterThan(0.1)
    expect(speed).toBeLessThan(0.7)
    expect(j.angle).toBeLessThan(atRelease)
    run(0.59)
    expect(Math.abs(j.omega)).toBeLessThan(speed)
    run(3.1)
    expect(j.moving).toBe(false)
    expect(j.omega).toBe(0)
    expect(j.time).toBe(1)
  })
  it('lets the viewer check the bowl and return to the same screw setting', () => {
    const { journey: j } = scene('balance')
    j.balance(0.753)
    j.enter('street')
    expect(j.speed).toBe(0.75)
    j.enter('balance')
    expect(j.speed).toBe(0.75)
    j.balance(-0.03)
    expect(j.speed).toBe(0)
    j.balance(-0.87)
    j.enter('haul')
    expect(j.speed).toBe(0)
  })
  it('only extends while held and retracts after the full stroke', () => {
    const { journey: j, run, cues } = scene('push')
    j.press(true)
    run(pushTime * 0.25)
    j.press(false)
    run(1.12)
    expect(j.time).toBeCloseTo(0.25)
    expect(j.moving).toBe(false)
    j.press(true)
    run(pushTime * 0.75 + 0.06)
    expect(j.time).toBe(1)
    expect(j.held).toBe(false)
    expect(cues).toEqual(['land'])
    run(0.86)
    expect(j.retract).toBe(1)
    expect(j.moving).toBe(false)
    j.press(true)
    j.enter('line')
    run(1.2)
    expect(j.time).toBe(0)
    expect(j.held).toBe(false)
  })
  it('starts straight by hand and only demonstrates unequal thrust on autoplay', () => {
    const { journey: j, run } = scene('push')
    const start = j.angle
    j.press(true)
    run(pushTime / 2)
    j.press(false)
    run(0.5)
    expect(j.steer).toBe(0)
    expect(j.angle).toBeCloseTo(start - (cutterRate * pushTime) / 2)
    j.steer = -0.75
    j.play()
    run(pushTime / 2 + 0.1)
    expect(j.steer).toBe(-0.75)
    expect(j.angle).toBeCloseTo(start - cutterRate * pushTime)
    const restored = arrival(decodeShareState(encodeShareState(pack(j.read()))))
    expect(restored.angle).toBeCloseTo(j.angle)
    expect(restored.steer).toBe(-0.75)
    j.play()
    expect(j.steer).toBeGreaterThan(0)
    run(pushTime + 0.9)
    j.press(true)
    expect([j.steer, j.time, j.retract]).toEqual([0, 0, 0])
  })
  it('returns missed pieces, snaps once per joint, locks the key and fills the annulus', () => {
    const { journey: j, run, cues } = scene('line')
    j.dragPiece(0.49)
    j.place(false)
    run(0.35)
    expect(j.time).toBe(0)
    expect(cues).toEqual([])
    for (let n = 0; n < 6; n++) {
      j.dragPiece(0.84)
      expect(j.time).toBeLessThan(n + 1)
      expect(j.blocked).toBe(true)
      j.dragPiece(1)
      run(0.316)
      expect(Math.floor(j.time)).toBe(n + 1)
      expect(cues).toHaveLength(n + 1)
      expect(cues[n]).toBe(n === 5 ? 'latch' : 'land')
    }
    expect(cues).toEqual(['land', 'land', 'land', 'land', 'land', 'latch'])
    run(1)
    expect(j.time).toBeGreaterThan(6)
    expect(j.time).toBeLessThan(7)
    run(3)
    expect(j.moving).toBe(false)
    expect(j.time).toBe(7)
  })
  it('keeps the clod in place while paused and does not carry sound cues across steps', () => {
    const { journey: j, run, cues } = scene('haul')
    j.play()
    run(2.5)
    j.playing = false
    run(1)
    expect(j.time).toBeCloseTo(2.5)
    j.play()
    run(travelTime)
    expect(j.moving).toBe(false)
    expect(cues).toEqual(['gravel', 'gravel'])
    j.enter('through')
    j.play()
    run(0.91)
    j.enter('push')
    run(21)
    expect(cues.at(-1)).toBe('fracture')
    expect(cues).not.toContain('train')
    j.enter('through')
    j.play()
    run(finaleTime + 0.31)
    expect(cues.slice(-4)).toEqual(['fracture', 'land', 'train', 'bowl'])
    expect(j.time).toBe(finaleTime)
    expect(j.moving).toBe(false)
  })
  it('keeps reduced motion still between explicit taps', () => {
    const { journey: j, run } = scene('street', true)
    for (const step of VIEWS) {
      j.enter(step)
      if (step === 'haul' || step === 'through') {
        for (const t of stops[step].slice(1)) {
          j.play()
          expect(j.time).toBe(t)
        }
      } else if (step === 'line') {
        for (let n = 0; n < 6; n++) j.place(true)
        expect(j.time).toBe(6)
        j.play()
        expect(j.time).toBeGreaterThan(6.5)
        expect(j.time).toBeLessThan(7)
        j.play()
        expect(j.time).toBe(7)
      } else if (step === 'push') {
        j.press(true)
        j.press(false)
        expect(j.time).toBe(0.25)
      }
      const instant = j.read()
      run(1)
      expect(j.read()).toEqual(instant)
      expect(j.moving).toBe(false)
    }
  })
  it('freezes partial cutting and grouting on share, and resumes on demand', () => {
    const cut = new Journey(arrival({ step: 'bite', tried: '1', at: '.471', angle: '1.49' }), false)
    const line = new Journey(arrival({ step: 'line', at: '6.411' }), false)
    for (const j of [cut, line]) {
      const before = j.read()
      expect(j.moving).toBe(false)
      j.tick(0.216)
      expect(j.read()).toEqual(before)
      j.play()
      j.tick(0.216)
      expect(j.time).toBeGreaterThan(before.time)
    }
  })
  it('round trips each view through site share links and bounds bad inputs', () => {
    for (const step of VIEWS) {
      const { journey: j } = scene(step)
      j.jump(step === 'through' ? 15.37 : step === 'haul' ? 6.77 : step === 'line' ? 4 : 0.79)
      if (step === 'balance') j.balance(-0.93)
      j.steer = -0.83
      const link = encodeShareState(pack(j.read()))
      const restored = arrival(decodeShareState(link))
      expect(pack(restored)).toEqual(pack(j.read()))
      expect(new Journey(restored, false).playing).toBe(false)
    }
    expect(arrival({ step: 'unknown', speed: 'nan' })).toMatchObject({ step: 'street', speed: 0 })
    expect(arrival({ step: 'push', at: '66', steer: '-9' })).toMatchObject({ time: 1, steer: -1 })
    expect(arrival({ step: 'line', at: '-4' }).time).toBe(0)
  })
})
