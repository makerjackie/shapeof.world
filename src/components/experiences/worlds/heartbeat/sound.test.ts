import { afterEach, describe, expect, it, vi } from 'vitest'
import { setWorldAudioMuted, setWorldPaused } from '~/lib/world-playback'
import { Thump } from './sound'

/** A graph probe, not an audio emulator. It records future start/stop times
 * and output connections. Timbre and level need a real Web Audio engine. */
function probe() {
  const sources: Array<{ startAt: number; stopAt: number }> = []
  const outputs: Array<{ off: boolean; fadeAt: number }> = []
  const destination = {}
  const param = {
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {},
  }
  const node = () => {
    const output = { off: false, fadeAt: Infinity }
    return {
      connect(to: object) { if (to === destination) outputs.push(output); return to },
      disconnect() { output.off = true },
      frequency: { ...param }, Q: { ...param },
      gain: { ...param, linearRampToValueAtTime(_: number, at: number) { output.fadeAt = at } },
    }
  }
  const source = () => {
    const s = { startAt: Infinity, stopAt: Infinity }
    sources.push(s)
    return { ...node(), start(at: number) { s.startAt = at }, stop(at: number) { s.stopAt = at } }
  }
  const context = {
    destination, currentTime: 0, sampleRate: 8000, state: 'running',
    async close() { this.state = 'closed' },
    createGain: node, createBiquadFilter: node, createConvolver: node, createWaveShaper: node,
    createBufferSource: source, createOscillator: source,
    createBuffer(_channels: number, n: number, sampleRate: number) {
      return { sampleRate, getChannelData() { return new Float32Array(n) } }
    },
  }
  const page = { hidden: false }
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', { setTimeout: (done: () => void) => done() })
  vi.stubGlobal('AudioContext', function () { return context })
  return { context, page, sources, outputs }
}

afterEach(() => {
  setWorldPaused(false)
  setWorldAudioMuted(false)
  vi.unstubAllGlobals()
})

describe('heart sound lifecycle', () => {
  it('never queues a first knock before a gesture or a catch-up sound after mute, pause or background', () => {
    const { sources, page, context } = probe(), player = new Thump()
    player.play(true)
    player.start()
    setWorldAudioMuted(true)
    player.play(false)
    setWorldAudioMuted(false)
    setWorldPaused(true)
    player.play(true)
    setWorldPaused(false)
    page.hidden = true
    player.play(false)
    page.hidden = false
    expect(sources).toHaveLength(0)
    player.play(true)
    expect(sources).toHaveLength(4)
    player.close()
    player.close()
    player.play(false)
    expect(context.state).toBe('closed')
    expect(sources).toHaveLength(4)
  })

  it('silences both primary and delayed components, including the old chest response, before the next attack', () => {
    const { context, sources, outputs } = probe(), player = new Thump()
    player.start()
    player.play(true)
    expect(sources[2].startAt - sources[0].startAt).toBeCloseTo(.026)
    context.currentTime = .012
    player.play(false)
    expect(sources).toHaveLength(8)
    expect(sources[6].startAt - sources[4].startAt).toBeCloseTo(.034)
    expect(sources.slice(0, 4).every(source => source.stopAt < sources[4].startAt)).toBe(true)
    expect(outputs[0].fadeAt).toBeLessThan(sources[4].startAt)
    expect(outputs[0].off).toBe(true)
    context.currentTime = .02
    setWorldPaused(true)
    player.hush()
    expect(outputs[1].off).toBe(true)
    expect(sources.slice(4).every(source => source.stopAt === context.currentTime)).toBe(true)
    player.close()
  })
})
