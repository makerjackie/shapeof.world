import { describe, expect, it } from 'vitest'
import { ENTRY, SPLASH, TEI } from './arrival'
import { clockAt, rideSeconds } from './mission'
import { makeEffect } from './return-sound'
import { events, rideMix } from './soundscape'

describe('noise and contact on the way home', () => {
  it('keeps the external air and sea quiet until arrival', () => {
    for (let at = 217; at < rideSeconds; at += .089) {
      const stamp = clockAt(at / rideSeconds)
      const m = rideMix(at / rideSeconds, false, false)
      if (stamp < ENTRY) expect((m.pressure ?? 0) + (m.wind ?? 0) + (m.ocean ?? 0)).toBe(0)
      if (stamp < TEI.from || stamp >= TEI.to) {
        if (stamp > TEI.from - 4) expect(m.engine).toBe(0)
      }
      if (stamp >= ENTRY && stamp < SPLASH - 47) expect(m.ocean).toBe(0)
    }
    const blackout = events.filter(([at, [cue]]) => {
      const get = clockAt(at / rideSeconds)
      return cue === 'radio' && get >= ENTRY + 28 && get < ENTRY + 231
    })
    expect(blackout).toHaveLength(0)
    const splash = events.find(([, [name]]) => name === 'water')![0]
    expect(clockAt(splash / rideSeconds)).toBeCloseTo(SPLASH, 2)
  })
  it('has headroom and no discontinuity at the start or end of the new effects', () => {
    const ctx = {
      createBuffer(channels: number, samples: number) {
        const a = Array.from({ length: channels }, () => new Float32Array(samples))
        return { numberOfChannels: channels, getChannelData: (i: number) => a[i] }
      },
    } as unknown as BaseAudioContext
    for (const id of ['pressure', 'wind', 'ocean', 'water', 'cloth'] as const) {
      const buffer = makeEffect(ctx, id)
      for (let i = 0; i < 2; i++) {
        const x = buffer.getChannelData(i)
        let energy = 0, peak = 0
        for (const v of x) { peak = Math.max(peak, Math.abs(v)); energy += v*v }
        expect(peak).toBeLessThan(.93)
        expect(Math.sqrt(energy/x.length)).toBeGreaterThan(.018)
        if (id === 'water' || id === 'cloth') {
          expect(Math.abs(x[0])).toBe(0)
          expect(Math.abs(x.at(-1)!)).toBe(0)
        } else {
          expect(x.length / 24000).toBeGreaterThan(12)
          expect(Math.abs(x[0] - x.at(-1)!)).toBeLessThan(.25)
        }
      }
    }
  })
})
