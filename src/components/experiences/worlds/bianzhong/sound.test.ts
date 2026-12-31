import { describe, expect, it } from 'vitest'
import { FACE, HZ, SIDE, STRIKES } from './model'
import { PLAYABLE } from './register'
import { impulse } from './sound'

/** Amplitude at a single frequency after a Hann window. Keeps the tone
 * comparison independent of the arrival of the mallet. */
function level(samples: Float32Array, rate: number, hz: number, start = .04, seconds = 1.4) {
  const begin = Math.round(rate*start), n = Math.round(rate*seconds)
  let sine = 0, cosine = 0
  const step = hz*2*Math.PI/rate
  for (let i=0; i<n; i++) {
    const s = samples[begin+i]*(1-Math.cos(2*Math.PI*i/n))
    sine += s*Math.sin(i*step)
    cosine += s*Math.cos(i*step)
  }
  return 2*Math.hypot(sine,cosine)/n
}

describe('synthesised strike, before room reflections', () => {
  it('leaves enough attack headroom for all ten playable strikes', () => {
    for (const pitches of PLAYABLE) for (const mode of STRIKES) {
      const wave = impulse(mode, 24000, { pitches })
      const peak = wave.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
      expect(peak).toBeLessThan(.76)
      expect(peak).toBeGreaterThan(.17)
    }
  })

  for (const rate of [44100,48000]) for (const mode of STRIKES) {
    it(mode+' leads at '+rate+' Hz with a quieter partner and faster decaying partials', () => {
      const samples = impulse(mode,rate)
      const main = HZ[mode], other = HZ[mode===FACE ? SIDE : FACE]
      const peak = level(samples,rate,main), secondary = level(samples,rate,other)
      expect(peak).toBeGreaterThan(secondary*6)
      expect(secondary).toBeGreaterThan(.01*peak)
      for (const shift of [-.1,.1]) expect(level(samples,rate,main+shift)).toBeLessThan(peak)
      const partial = (mode===FACE ? 1399 : 1535)*HZ.face/494
      const decay = (hz: number) => level(samples,rate,hz,.6,.15)/level(samples,rate,hz,.02,.15)
      expect(decay(main)).toBeLessThan(.65)
      expect(decay(partial)).toBeLessThan(decay(main)*.25)
      expect(samples.reduce((a,b)=>Math.max(a,Math.abs(b)),0)).toBeLessThan(.85)
      expect(samples[0]).toBe(0)
      expect(Math.abs(samples.at(-1)!)).toBe(0)
    })
  }
})

