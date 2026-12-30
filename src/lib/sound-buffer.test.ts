import { afterEach, expect, it, vi } from 'vitest'
import { joinAmbience, loadRecording, tamePeaks } from './sound-buffer'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function stereo(rate: number, values: Float32Array) {
  const channels = [values, values.map(x => -.25 * x)]
  return {
    sampleRate: rate, length: values.length, duration: values.length / rate, numberOfChannels: 2,
    getChannelData: (ch: number) => channels[ch],
  } as AudioBuffer
}

it.each([44100, 48000])('keeps AAC padding outside the join and preserves the channel balance at %i Hz', rate => {
  const track = Float32Array.from({ length: rate }, (_, i) => Math.sin(2 * Math.PI * 167 * i / rate))
  track.fill(0, 0, Math.floor(.021 * rate))
  track.fill(0, Math.ceil(.979 * rate))
  const buffer = stereo(rate, track)
  const { loopStart, loopEnd } = joinAmbience(buffer)
  expect(loopStart).toBeGreaterThan(.021)
  expect(loopEnd).toBeLessThan(.979)
  const left = Math.round(loopEnd * rate) - 1, right = Math.round(loopStart * rate)
  expect(Math.abs(track[left] - track[right])).toBeLessThan(.06)
  expect(buffer.getChannelData(1)[left]).toBeCloseTo(-.25 * track[left], 6)
})

it('controls a sharp contact in one take without delaying it or changing the adjacent takes', () => {
  const track = new Float32Array(4800).fill(.06)
  track[1300] = -.94
  track[2399] = .75
  track[2450] = .86
  const buffer = stereo(48000, track)
  tamePeaks(buffer, .18, .025, .05)
  expect(Math.min(...track)).toBeCloseTo(-.18, 6)
  expect(track[1300]).toBeCloseTo(-.18, 6)
  expect(buffer.getChannelData(1)[1300]).toBeCloseTo(.045, 6)
  expect(track[1199]).toBeCloseTo(.06, 6)
  expect(track[2399]).toBeCloseTo(.18, 6)
  expect(track[2450]).toBeCloseTo(.86, 6)
})

it.each(['timeout', 'leave'])('ignores a decode that finishes after %s', async how => {
  vi.useFakeTimers()
  const controller = new AbortController()
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(2) })))
  const decode = vi.fn(() => new Promise(resolve => setTimeout(() => resolve({ duration: 1 }), 5000)))
  const result = loadRecording({ decodeAudioData: decode } as unknown as AudioContext, '/local.m4a', controller.signal)
  await vi.advanceTimersByTimeAsync(1)
  expect(decode).toHaveBeenCalledOnce()
  if (how === 'leave') controller.abort()
  await vi.advanceTimersByTimeAsync(5000)
  expect(await result).toBeUndefined()
  expect(vi.getTimerCount()).toBe(0)
})
