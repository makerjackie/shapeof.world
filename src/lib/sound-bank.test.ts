import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SoundBank } from './sound-bank'
import { holdWorldAudio, resetWorldPlaybackForTests, setWorldAudioMuted, setWorldPaused } from './world-playback'

const clips = {
  air: { url: '/assets/test/v1/air.m4a', cut: [.075, 29.3] },
  pin: [.075, .3, .5].map(t => ({ url: '/pin.m4a', cut: [t, t + .1] as const })),
} as const
const param = () => ({ value: 0, setTargetAtTime: vi.fn() })
const node = () => ({ connect: (to: unknown) => to, disconnect: vi.fn() })
function voice() {
  return { ...node(), playbackRate: param(), start: vi.fn(), stop: vi.fn(), loop: false, loopStart: 0, loopEnd: 0 }
}
const gesture = { hasBeenActive: false }
class Clock {
  state = 'running'
  destination = node()
  currentTime = 2
  voices: ReturnType<typeof voice>[] = []
  gains: ReturnType<typeof param>[] = []
  close = vi.fn(async () => { this.state = 'closed' })
  decodeAudioData = vi.fn(async () => ({ duration: 30 }))
  createGain() { const gain = param(); this.gains.push(gain); return { ...node(), gain } }
  createChannelSplitter() { return node() }
  createBiquadFilter() { return { ...node(), frequency: param(), Q: param() } }
  createStereoPanner() { return { ...node(), pan: param() } }
  createBufferSource() { const v = voice(); this.voices.push(v); return v }
  get live() { return this.voices.filter(v => !v.stop.mock.calls.length) }
}
let c: Clock
const request = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
const opened = () => {
  const bank = new SoundBank(clips, { bed: .8, action: .9 })
  bank.open(c as unknown as AudioContext)
  return bank
}
beforeEach(() => {
  c = new Clock()
  gesture.hasBeenActive = true
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('window', {})
  vi.stubGlobal('navigator', { userActivation: gesture })
  vi.stubGlobal('fetch', request.mockClear())
})
afterEach(() => {
  resetWorldPlaybackForTests()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('world sound bank', () => {
  it('waits for a gesture and decodes one file for three variations, without replaying missed hits', async () => {
    gesture.hasBeenActive = false
    const bank = opened()
    expect(request).not.toHaveBeenCalled()
    gesture.hasBeenActive = true
    setWorldAudioMuted(true)
    bank.open(c as unknown as AudioContext)
    expect(request).not.toHaveBeenCalled()
    setWorldAudioMuted(false)
    bank.open(c as unknown as AudioContext)
    expect(bank.play('pin')).toBe(false)
    bank.bed('air', .5)
    await vi.waitFor(() => expect(c.live).toHaveLength(1))
    expect(request).toHaveBeenCalledTimes(2)
    expect(c.live[0]).toMatchObject({ loop: true, loopStart: .075, loopEnd: 29.3 })
    expect(c.gains[0].setTargetAtTime).toHaveBeenLastCalledWith(.4, 2, expect.any(Number))
    bank.bed('air', .8)
    expect(c.live).toHaveLength(1)
    bank.play('pin', 1, 1, .1)
    expect(c.live[1].start.mock.calls[0][0]).toBeCloseTo(2.1)
    expect(c.gains[1].value).toBeGreaterThan(.85)
    expect(c.gains[1].value).toBeLessThan(.95)
    bank.close()
    expect(c.live).toHaveLength(0)
    expect(c.close).not.toHaveBeenCalled()
  })

  it('can fade between two environmental perspectives on one AAC timeline, including a silent first channel', async () => {
    const bank = opened()
    bank.bed('air', [0, .9])
    await vi.waitFor(() => expect(c.live).toHaveLength(1))
    expect(c.gains[1].setTargetAtTime).toHaveBeenLastCalledWith(0, 2, expect.any(Number))
    expect(c.gains[2].setTargetAtTime).toHaveBeenLastCalledWith(.9, 2, expect.any(Number))
    bank.bed('air', [.7, .2])
    expect(c.gains[1].setTargetAtTime).toHaveBeenLastCalledWith(.7, 2, expect.any(Number))
    expect(c.gains[2].setTargetAtTime).toHaveBeenLastCalledWith(.2, 2, expect.any(Number))
    expect(c.voices).toHaveLength(1)
    setWorldPaused(true)
    expect(c.live).toHaveLength(0)
    setWorldPaused(false)
    expect(c.live).toHaveLength(1)
    expect(c.gains.at(-1)!.setTargetAtTime).toHaveBeenLastCalledWith(.2, 2, expect.any(Number))
    bank.close()
  })

  it('keeps a single bed while limiting all active banks to eight sources and never repeats a take', async () => {
    const a = opened(), b = opened()
    a.bed('air', 1)
    await vi.waitFor(() => expect(c.live).toHaveLength(1))
    const last = [-1, -1]
    for (let i = 0; i < 42; i++) {
      const bank = i % 2 ? a : b
      expect(bank.play('pin')).toBe(true)
      const cut = c.live.at(-1)!.start.mock.calls[0][1]
      expect(cut).not.toBe(last[i % 2])
      last[i % 2] = cut
      expect(c.live.length).toBeLessThanOrEqual(8)
    }
    expect(c.live[0].loop).toBe(true)
    a.close()
    b.close()
    expect(c.live).toHaveLength(0)
  })

  it('cancels future cues across pause, mute and nested page holds, resuming only the requested loop', async () => {
    const bank = opened()
    bank.bed('air', 1)
    await vi.waitFor(() => expect(c.live).toHaveLength(1))
    for (const gate of [setWorldAudioMuted, setWorldPaused]) {
      bank.play('pin', 1, 1, 4)
      gate(true)
      expect(c.live).toHaveLength(0)
      expect(bank.play('pin')).toBe(false)
      gate(false)
      expect(c.live).toHaveLength(1)
      expect(c.live[0].loop).toBe(true)
    }
    const first = holdWorldAudio(), second = holdWorldAudio()
    first()
    expect(c.live).toHaveLength(0)
    bank.stop()
    second()
    expect(c.live).toHaveLength(0)
    bank.close()
  })

  it('drops unsupported and late decodes and ignores completions after disposal', async () => {
    vi.useFakeTimers()
    c.decodeAudioData.mockRejectedValueOnce(new Error('codec'))
    c.decodeAudioData.mockImplementationOnce(async () => {
      await new Promise(resolve => setTimeout(resolve, 5000))
      return { duration: 30 }
    })
    const bank = opened()
    bank.bed('air', 1)
    await vi.advanceTimersByTimeAsync(5100)
    expect(bank.play('pin')).toBe(false)
    expect(c.live).toHaveLength(0)
    bank.close()
    const other = opened()
    other.bed('air', 1)
    other.close()
    await vi.advanceTimersByTimeAsync(100)
    expect(c.live).toHaveLength(0)
  })
})
