import { afterEach, describe, expect, it, vi } from 'vitest'
import { probeSound, StormSound } from './sound'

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
    createBiquadFilter() { return { ...node(), frequency: control() } }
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
  vi.stubGlobal('window', { AudioContext: FakeContext })
  vi.stubGlobal('fetch', fetch)
  return { fetch, document, start, stop, close, decoded }
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('storm sound', () => {
  it('levels all six decoded loops once and leaves no nonzero seam', async () => {
    const { decoded } = audioFixture()
    const sound = new StormSound()
    sound.start()
    sound.prepare(false)
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(6))
    expect(decoded).toHaveLength(6)
    for (const data of decoded) {
      expect(Math.abs(data[0]) + Math.abs(data.at(-1)!)).toBe(0)
      expect(data.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeLessThan(.013)
    }
    sound.dispose()
  })

  it('waits for a visible page, loads each clip once and cancels delayed thunder on mute', async () => {
    const { fetch, document, start, stop, close } = audioFixture()
    const sound = new StormSound()
    document.hidden = true
    sound.start(); sound.prepare()
    expect(fetch).not.toHaveBeenCalled()
    document.hidden = false
    sound.start(); sound.prepare(); sound.prepare()
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(11))
    expect(fetch).toHaveBeenCalledTimes(11)
    sound.shot('thunder1', 0.85, 5)
    expect(start).toHaveBeenCalledWith(7)
    expect(sound.report.strikes).toBe(1)
    sound.setOn(false)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalledWith(2)
    expect(sound.report.strikes).toBe(0)
    sound.shot('gust', 0.5)
    expect(start).toHaveBeenCalledTimes(1)
    sound.start()
    sound.shot('thunder2', 0.7, 8)
    sound.cancelShots()
    expect(stop).toHaveBeenCalledTimes(2)
    expect(sound.report.on).toBe(true)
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

  it('uses just one local wind loop while the clips load, even through a rapid mute', async () => {
    const { start, stop } = audioFixture()
    const sound = new StormSound()
    sound.probe(14, 0)
    expect(start).not.toHaveBeenCalled()
    sound.start(); sound.prepare(false)
    sound.probe(10, 0); sound.probe(14, 0)
    expect(start).toHaveBeenCalledTimes(1)
    expect(sound.report.preview).toBe(true)
    sound.setOn(false)
    expect(stop).toHaveBeenCalledTimes(1)
    sound.start(); sound.probe(14, 0)
    expect(start.mock.calls[1][0]).toBeGreaterThanOrEqual(stop.mock.calls[0][0])
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(6))
    sound.probe(14, 0); sound.probe(0, 0)
    expect(stop).toHaveBeenCalledTimes(2)
    expect(sound.report.preview).toBe(false)
    expect(sound.report.playing).toContain('wall')
    sound.dispose()
  })

  it('defers thunder until flight and cancels old loops on a rapid mute or a visibility change', async () => {
    const { fetch, start, stop, close } = audioFixture()
    const sound = new StormSound()
    sound.start(); sound.prepare(false)
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(6))
    const mix = probeSound(14)
    const update = () => sound.update(mix.levels, mix.muffle, 0)
    update(); update()
    expect(sound.report.playing).toHaveLength(5)
    expect(start).toHaveBeenCalledTimes(5)
    sound.setOn(false); sound.setOn(false); update()
    expect(stop).toHaveBeenCalledTimes(5)
    expect(sound.report.playing).toEqual([])
    sound.start(); update(); update()
    expect(start).toHaveBeenCalledTimes(10)
    expect(start.mock.calls[5][0]).toBeGreaterThanOrEqual(stop.mock.calls[0][0])
    expect(fetch).toHaveBeenCalledTimes(6)
    sound.prepare()
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(11))
    sound.dispose(); sound.start(); update()
    expect(close).toHaveBeenCalledOnce()
    expect(sound.report).toMatchObject({ on: false, state: 'none', playing: [], strikes: 0 })
  })

  it('keeps the remaining layers and retries a failed clip after a delay', async () => {
    const { fetch } = audioFixture()
    const now = vi.spyOn(Date, 'now').mockReturnValue(10000)
    fetch.mockRejectedValueOnce(new Error('temporary network failure'))
    const sound = new StormSound()
    sound.start(); sound.prepare()
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(10))
    sound.prepare()
    expect(fetch).toHaveBeenCalledTimes(11)
    now.mockReturnValue(19000)
    sound.prepare()
    await vi.waitFor(() => expect(sound.report.loaded).toHaveLength(11))
    expect(fetch).toHaveBeenCalledTimes(12)
    sound.dispose()
  })
})
