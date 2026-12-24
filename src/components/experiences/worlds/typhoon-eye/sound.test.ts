import { afterEach, describe, expect, it, vi } from 'vitest'
import { StormSound } from './sound'

function audioFixture() {
  const start = vi.fn(), stop = vi.fn(), close = vi.fn(async () => undefined)
  const control = () => ({ value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), setValueCurveAtTime: vi.fn() })
  const node = () => ({ connect: (next: unknown) => next, disconnect: vi.fn() })
  const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
  const document = { hidden: false }
  class FakeContext {
    currentTime = 2
    state = 'running'
    close = close
    createGain() { return { ...node(), gain: control() } }
    createStereoPanner() { return { ...node(), pan: control() } }
    createBiquadFilter() { return { ...node(), frequency: control() } }
    createDynamicsCompressor() { return { ...node(), threshold: control(), ratio: control(), attack: control(), release: control() } }
    createBufferSource() { return { ...node(), playbackRate: control(), start, stop } }
    async decodeAudioData() { return { duration: 21 } }
  }
  vi.stubGlobal('document', document)
  vi.stubGlobal('window', { AudioContext: FakeContext })
  vi.stubGlobal('fetch', fetch)
  return { fetch, document, start, stop, close }
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('storm sound', () => {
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
