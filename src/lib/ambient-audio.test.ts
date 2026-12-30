import { describe, expect, it } from 'vitest'
import { airSamples, extendNoiseLoop, levelAmbience, noiseBuffer } from './ambient-audio'

const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
function range(data: Float32Array, rate: number) {
  const windows = Array.from({ length: Math.floor(data.length * 4 / rate) }, (_, i) =>
    rms(data.subarray(i * rate / 4, (i + 1) * rate / 4)))
  return 20 * Math.log10(Math.max(...windows) / Math.min(...windows))
}

describe('outdoor ambience', () => {
  it.each([620, 1450, 3200])('keeps even air at %i Hz through the join', cutoff => {
    const samples = airSamples(16000, 235680, 6703, cutoff)
    expect(range(samples, 16000)).toBeLessThan(3)
    expect(samples[0]).toEqual(samples.at(-1))
    expect(rms(samples)).toBeLessThan(.007)
    expect(rms(samples)).toBeGreaterThan(.001)
  })

  it('flattens a periodic 0.5 Hz swell, removes DC and preserves the stereo image', () => {
    const rate = 16000, length = rate * 8
    const left = airSamples(rate, length, 19).map((v, i) => .025 + v * (14 + 11 * Math.sin(Math.PI * i / rate)))
    const right = left.map(x => x * .5)
    const buffer = { length, sampleRate: rate, numberOfChannels: 2, getChannelData: (ch: number) => ch ? right : left }
    levelAmbience(buffer as AudioBuffer)
    expect(range(left, rate)).toBeLessThan(3)
    expect(Math.abs(left.reduce((a, b) => a + b, 0) / length)).toBeLessThan(1e-7)
    expect(rms(left) / rms(right)).toBeCloseTo(2, 4)
    expect(rms(left)).toBeLessThan(.004)
    expect(Math.abs(left[0] - left.at(-1)!)).toBeLessThan(.001)
  })
})

describe('loop preparation', () => {
  it('shares a long even noise floor with matched edges and independent channels', () => {
    const context = {
      createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
        const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
        return { sampleRate, length, getChannelData: (ch: number) => data[ch] }
      },
    }
    const loop = noiseBuffer(context as unknown as BaseAudioContext, 7)
    expect(loop.length / loop.sampleRate).toBeGreaterThan(10)
    expect(loop.length).toBeLessThan(300000)
    const left = loop.getChannelData(0), right = loop.getChannelData(1)
    for (const samples of [left, right]) {
      expect(Math.abs(samples[0]) + Math.abs(samples.at(-1)!)).toBe(0)
      expect(range(samples, loop.sampleRate)).toBeLessThan(1)
      expect(rms(samples)).toBeCloseTo(1 / 3, 2)
    }
    const cross = left.reduce((sum, x, i) => sum + x * right[i], 0)
    expect(Math.abs(cross / left.length / rms(left) / rms(right))).toBeLessThan(.01)
  })

  it('has no isolated jump at the joins of a short field recording', () => {
    const createBuffer = (numberOfChannels: number, length: number, sampleRate: number) => {
      const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
      return { sampleRate, length, numberOfChannels, getChannelData: (i: number) => data[i] } as AudioBuffer
    }
    const ctx = { createBuffer } as unknown as BaseAudioContext
    const sample = createBuffer(2, 8 * 16000, 16000)
    for (let i = 0; i < 2; i++) sample.getChannelData(i).set(airSamples(16000, sample.length, 55 + i))
    const loop = levelAmbience(extendNoiseLoop(ctx, sample))
    expect(loop.length / loop.sampleRate).toBeGreaterThan(12)
    for (let ch = 0; ch < 2; ch++) {
      const x = loop.getChannelData(ch), mid = x.length / 2
      expect(range(x, loop.sampleRate)).toBeLessThan(3)
      expect(Math.abs(x[mid] - x[mid - 1])).toBeLessThan(.01)
      expect(Math.abs(x[0] - x.at(-1)!)).toBe(0)
    }
  })

  it('keeps an isolated peak at a quiet block boundary under the stereo ceiling', () => {
    const length = 24000, left = new Float32Array(length)
    left[12000] = .98
    const right = left.map(x => -x / 2)
    const sample = { length, sampleRate: 24000, numberOfChannels: 2, getChannelData: (ch: number) => ch ? right : left }
    const buffer = levelAmbience(sample as AudioBuffer, .002)
    expect(buffer).toBe(sample)
    expect(Math.max(...left.map(Math.abs))).toBeLessThanOrEqual(.010001)
    expect(left[12000]).toBeGreaterThan(.005)
    expect(right[12000]).toBeCloseTo(-left[12000] / 2, 6)
    expect(Math.abs(left[0])).toBe(0)
    expect(Math.abs(left.at(-1)!)).toBe(0)
  })
})
