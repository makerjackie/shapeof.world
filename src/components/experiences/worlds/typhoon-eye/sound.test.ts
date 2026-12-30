import { afterEach, describe, expect, it, vi } from 'vitest'
import { probeSound, stormMix, StormSound } from './sound'

function audioFixture() {
  const decoded: Float32Array[] = []
  const start = vi.fn(), stop = vi.fn(), close = vi.fn(async () => undefined)
  const control = () => ({ value: 1, cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), setValueCurveAtTime: vi.fn() })
  const node = () => ({ connect: (next: unknown) => next, disconnect: vi.fn() })
  const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
  const document = { hidden: false }
  class FakeContext {
    currentTime = 2
    sampleRate = 8000
    createBuffer(_channels: number, size: number) { return { getChannelData: () => new Float32Array(size) } }
    state = 'running'
    close = close
    createGain() { return { ...node(), gain: control() } }
    createStereoPanner() { return { ...node(), pan: control() } }
    createBiquadFilter() { return { ...node(), frequency: control(), Q: control() } }
    createDynamicsCompressor() { return { ...node(), threshold: control(), ratio: control(), attack: control(), release: control() } }
    createBufferSource() { return { ...node(), playbackRate: control(), start, stop } }
    async decodeAudioData() {
      const channel = new Float32Array(21 * this.sampleRate)
      for (let i = 0; i < channel.length; i++) channel[i] = .1 + (i % 2 ? .22 : -.22)
      decoded.push(channel)
      return { duration: 21, length: channel.length, sampleRate: this.sampleRate, numberOfChannels: 1, getChannelData: () => channel }
    }
  }
  vi.stubGlobal('document', document)
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('window', { AudioContext: FakeContext })
  vi.stubGlobal('fetch', fetch)
  return { fetch, document, start, stop, close, decoded }
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('storm sound', () => {
  it('keeps the eye quiet and sweeps without restarting or toggling layers', async () => {
    const { start, stop } = audioFixture()
    const sound = new StormSound()
    sound.start()
    sound.probe(0, 0)
    await vi.waitFor(() => expect(start).toHaveBeenCalledOnce())
    const at = (r: number) => {
      const p = probeSound(r)
      sound.probe(r, 0)
      return stormMix(p.levels, p.muffle, p.flow)
    }
    for (let i = 0; i < 14; i++) expect(at(i + 1).gain).toBeGreaterThan(at(i).gain)
    expect(at(0).cutoff).toBeLessThan(at(14).cutoff / 10)
    expect(at(14).gain / at(0).gain).toBeGreaterThan(4.4)
    expect(start).toHaveBeenCalledOnce()
    sound.dispose()
    expect(stop).toHaveBeenCalledOnce()
  })

  it('waits for visibility, fetches each file once and cancels delayed thunder on mute or jump', async () => {
    const { fetch, document, start, stop, close, decoded } = audioFixture()
    const sound = new StormSound()
    document.hidden = true
    sound.start()
    expect(fetch).not.toHaveBeenCalled()
    document.hidden = false
    sound.start()
    sound.start()
    await vi.waitFor(() => expect(decoded).toHaveLength(4))
    expect(fetch).toHaveBeenCalledTimes(4)
    sound.shot('thunder1', .85, 5)
    expect(start.mock.calls[0][0]).toBe(7)
    sound.setOn(false)
    expect(stop).toHaveBeenCalledTimes(1)
    sound.shot('gust', .5)
    expect(start).toHaveBeenCalledTimes(1)
    sound.start()
    sound.shot('thunder2', .7, 8)
    expect(start.mock.calls[1][1]).not.toBe(start.mock.calls[0][1])
    sound.cancelShots()
    expect(stop).toHaveBeenCalledTimes(2)
    sound.dispose()
    expect(close).toHaveBeenCalledOnce()
  })

  it('gives the strongest steady howl at the same point as the meter', () => {
    for (let r = 0; r < 60; r += 0.5) {
      const a = probeSound(r), b = probeSound(r + 0.5)
      expect(a.levels.wall < b.levels.wall).toBe(r < 14)
      expect(a.levels.rain < b.levels.rain).toBe(r < 14)
    }
    expect(probeSound(0).levels.wall).toBe(0)
    expect(probeSound(14).levels.wall).toBeCloseTo(0.9)
    expect(probeSound(14).muffle).toBe(0)
    expect(probeSound(0).muffle).toBeGreaterThan(0.5)
  })
})
