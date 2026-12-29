import { describe, expect, it, vi } from 'vitest'
import { MAX_GAIN, humPitch, levelFor, Sound } from './sound'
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

it('schedules both passes from the same audio clock and cancels every future onset on exit', () => {
  const currentTime = 12.345
  const starts: number[] = []
  const stops: number[] = []
  const connect = (dest: unknown) => dest
  const createGain = () => ({ connect, gain: { value: 0, cancelScheduledValues() {}, setTargetAtTime() {} } })
  const ctx = {
    currentTime,
    destination: {},
    state: 'running',
    createWaveShaper: () => ({ connect }),
    createGain,
    createBiquadFilter: () => ({ ...createGain(), frequency: {}, Q: {} }),
    createOscillator() {
      const index = starts.length
      return {
        connect,
        frequency: {},
        start: (t: number) => {
          starts[index] = t
        },
        stop: (t: number) => {
          stops[index] = t
        },
      }
    },
  }
  vi.stubGlobal('AudioContext', function () {
    return ctx
  })
  vi.stubGlobal('document', { hidden: false })
  try {
    const instrument = new Sound()
    instrument.arm()
    const list = [
      [0, 220, 4420],
      [0.323, 326],
      [0.641, 4167],
    ]
    const repeat = { gap: 0.64, loss: 0.85 }
    expect(instrument.sequence(list, 1, 1.25, repeat)).toBeUndefined()
    expect(starts).toHaveLength(0)
    instrument.silence(false)
    const clock = instrument.sequence(list, 1, 1.25, repeat)!
    const at = starts.slice().sort((a, b) => a - b)
    expect(at).toHaveLength(8)
    expect(at[0]).toBeGreaterThanOrEqual(currentTime + 1.25)
    expect(at[1]).toBe(at[0])
    for (let i = 0; i < 4; i++) expect(at[i + 4] - at[i]).toBeCloseTo(1 + repeat.gap, 10)
    ctx.currentTime = at[2] + 0.128
    expect(clock()).toBeCloseTo(0.451, 10)
    instrument.hush()
    expect(stops).toHaveLength(8)
    for (const t of stops) expect(t).toBeLessThanOrEqual(ctx.currentTime + 0.061)
  } finally {
    vi.unstubAllGlobals()
  }
})
