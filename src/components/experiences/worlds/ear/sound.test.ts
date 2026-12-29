import { describe, expect, it } from 'vitest'
import { MAX_GAIN, humPitch, levelFor } from './sound'
import { TAU } from './model'

describe('optional local microphone input and output levels', () => {
  it('detects the fundamental of a hum at common capture rates', () => {
    for (const rate of [44100, 48000])
      for (const hz of [85, 115, 220, 310, 490, 670]) {
        const samples = Float32Array.from({ length: 2048 }, (_, j) => {
          const x = (TAU * j * hz) / rate
          return 0.12 * Math.sin(x) + 0.066 * Math.sin(2 * x) + 0.016 * Math.sin(3 * x)
        })
        expect(humPitch(samples, rate)?.hz).toBe(hz)
      }
  })
  it('rejects silence and reduces output for high pitches', () => {
    expect(humPitch(new Float32Array(2048), 48000)).toBeNull()
    expect(levelFor(200)).toBeLessThanOrEqual(MAX_GAIN)
    expect(levelFor(5000)).toBeLessThan(0.4 * levelFor(500))
  })
})
