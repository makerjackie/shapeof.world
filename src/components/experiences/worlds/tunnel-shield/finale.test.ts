import { afterEach, describe, expect, it, vi } from 'vitest'
import { wakeAt } from './coat'
import { finaleTime, leaveAwning, reachBowl } from './drive'
import { flight, fracture } from './fracture'
import { arrival, Journey, stops } from './journey'

describe('receiving shaft', () => {
  it('pairs the chipped edges before release and varies the depth of the fragments', () => {
    const { geometry, seams } = fracture()
    const edges = new Map<string, number>()
    for (const { y, z } of seams) {
      if (Math.hypot(y, z) > 3.34) continue
      const key = y.toFixed(6) + '/' + z.toFixed(6)
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
    expect(edges.size).toBeGreaterThan(500)
    expect(Math.min(...edges.values())).toBeGreaterThanOrEqual(2)
    const c = geometry.getAttribute('center')
    const depths = new Set<number>()
    for (let i = 0; i < c.count; i++) depths.add(2 * (0.831 - c.getX(i)))
    expect(Math.max(...depths)).toBeGreaterThan(4 * Math.min(...depths))
    expect(geometry.index!.count / 3).toBeLessThan(48000)
    geometry.dispose()
  })
  it('touches down once in free fall and settles after one smaller arc', () => {
    for (const h of [0.11, 1.73, 6.4]) {
      for (const v of [0.3, 1.27]) {
        const { hit, hop } = flight(h, v, 0.17)
        expect(h + hit * (v - 4.905 * hit)).toBeCloseTo(0, 8)
        const rise = (t: number) => {
          const u = Math.min(hop, Math.max(0, t - hit))
          return 4.905 * u * (hop - u)
        }
        expect(rise(hit + hop / 2)).toBeGreaterThan(0)
        expect(rise(hit + hop / 2)).toBeLessThan(h)
        expect(rise(hit + hop)).toBeCloseTo(0, 8)
        expect(rise(hit + hop + 0.14)).toBe(0)
        expect(rise(19)).toBe(0)
      }
    }
  })
})

describe('last look', () => {
  it('keeps the cat asleep until the return, yawns, then looks up before the bowl', () => {
    expect(wakeAt(14.61)).toEqual({ lift: 0, yawn: 0, glance: 0, lids: 0 })
    expect(wakeAt(15.06).lift).toBeLessThan(0.5)
    const [, , , , , wide, look, last] = stops.through
    expect(wakeAt(wide)).toMatchObject({ yawn: 1, lids: 0, glance: 0 })
    expect(wakeAt(look)).toMatchObject({ yawn: 0, lift: 1 })
    expect(wakeAt(look).glance).toBeGreaterThan(0.98)
    expect(wakeAt(look).lids).toBeGreaterThan(0.85)
    expect(wakeAt(16.914).lids).toBeLessThan(0.15)
    expect(wakeAt(leaveAwning).lids).toBeGreaterThan(0.85)
    expect(last).toBe(finaleTime)
    expect(last - reachBowl).toBeGreaterThan(1.31)
  })
})

describe('app feedback and shared frames', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it('sends one pulse on balance and contact, then a thud and a fading train rumble', () => {
    const pulses: { kind: string; strength: number }[] = []
    vi.stubGlobal('ShapeOfWorldApp', {
      postMessage: (message: string) => {
        const { type, payload } = JSON.parse(message)
        if (type === 'haptic') pulses.push(payload)
      },
    })
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const j = new Journey(arrival({ step: 'balance' }), false)
    const play = (frames: number) => {
      for (let i = 0; i < frames; i++) {
        now += 1000 / 60
        j.tick(1 / 60)
      }
    }
    j.balance(0.23)
    j.balance(0.035)
    play(20)
    j.balance(0.001)
    expect(pulses).toEqual([{ kind: 'tick', strength: 0.63 }])
    j.enter('line')
    j.dragPiece(0.41)
    j.place(false)
    play(32)
    expect(pulses).toHaveLength(1)
    j.dragPiece(0.88)
    play(48)
    expect(pulses.at(-1)).toEqual({ kind: 'tap', strength: 0.68 })
    j.enter('through')
    j.jump(13)
    play(4)
    expect(pulses).toHaveLength(2)
    j.jump(0)
    j.play()
    play(60 * 13)
    expect(pulses[2]).toEqual({ kind: 'thud', strength: 0.91 })
    const train = pulses.slice(3)
    expect(train.length).toBeGreaterThan(8)
    expect(train.every((p) => p.kind === 'rumble')).toBe(true)
    expect(Math.max(...train.map((p) => p.strength))).toBe(0.81)
    expect(train[0].strength).toBeLessThan(0.32)
    expect(train.at(-1)!.strength).toBeLessThan(0.1)
  })
  it('validates flags, numbers and the last frame from a link', () => {
    expect(arrival({ step: 'bite', tried: 'yes', angle: 'invalid' })).toMatchObject({ tried: false, angle: 0.117 })
    expect(arrival({ step: 'through', tried: 'true', speed: '9', at: '55' })).toMatchObject({
      tried: true,
      speed: 0,
      time: finaleTime,
    })
    expect(arrival({ step: 'balance', speed: '-120', at: '-1' })).toMatchObject({ speed: -1, time: 0 })
  })
})
