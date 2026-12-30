// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetWorldPlaybackForTests, setWorldAudioMuted, setWorldPaused } from '~/lib/world-playback'
import { advance, DEFAULT_SETTINGS, initialState } from './model'
import { Ticker } from './sound'

// Only model the scheduling boundary. impacts.test.ts checks the recorded cuts
// and the contact geometry independently of any browser's audio hardware.
class Source {
  playbackRate = { value: 1 }
  buffer: unknown
  onended: (() => void) | null = null
  at = 0
  start(at: number) { this.at = at }
  connect() {}
  stop = vi.fn()
  disconnect = vi.fn()
}
const contexts: Output[] = []
class Output {
  currentTime = 10
  sampleRate = 48000
  state = 'suspended'
  nodes: Source[] = []
  constructor() { contexts.push(this) }
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
  async decodeAudioData() { return { duration: 2 } }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} } }
  createBufferSource() {
    const node = new Source()
    this.nodes.push(node)
    return node
  }
}

describe('watch sound lifetime', () => {
  const tab = { hidden: false }
  let ticker: Ticker
  beforeEach(() => {
    contexts.length = 0
    tab.hidden = false
    vi.stubGlobal('window', {})
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
    vi.stubGlobal('document', tab)
    vi.stubGlobal('AudioContext', Output)
    ticker = new Ticker()
  })
  afterEach(() => {
    ticker.close()
    resetWorldPlaybackForTests()
    vi.unstubAllGlobals()
  })

  it('does not unlock on navigation, a muted gesture or a background frame', () => {
    const a = initialState()
    ticker.visible()
    ticker.beat(a, advance(a, .125, DEFAULT_SETTINGS), DEFAULT_SETTINGS, .125)
    ticker.land(true)
    tab.hidden = true; ticker.unlock()
    tab.hidden = false; setWorldAudioMuted(true); ticker.unlock()
    setWorldAudioMuted(false); setWorldPaused(true); ticker.unlock()
    expect(contexts).toHaveLength(0)
    setWorldPaused(false)
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('output unavailable') } })
    expect(() => ticker.unlock()).not.toThrow()
  })

  it('uses one clock, preserves the order of three contacts, and only lands once on a manual step', async () => {
    ticker.unlock(); ticker.unlock()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(contexts).toHaveLength(1)
    const c = contexts[0], a = initialState(), b = advance(a, .125, DEFAULT_SETTINGS)
    ticker.beat(a, b, DEFAULT_SETTINGS, .125)
    ticker.beat(b, a, DEFAULT_SETTINGS, .125)
    expect(c.nodes).toHaveLength(3)
    const [pin, impulse, lock] = c.nodes
    expect(pin.at).toBeGreaterThan(c.currentTime)
    expect(impulse.at).toBeGreaterThan(pin.at)
    expect(lock.at).toBeGreaterThan(impulse.at)
    expect(lock.at).toBeLessThan(c.currentTime + .125)
    pin.onended?.()
    ticker.quiet(); ticker.quiet()
    expect(pin.stop).not.toHaveBeenCalled()
    expect(pin.disconnect).toHaveBeenCalledTimes(1)
    expect(lock.stop).toHaveBeenCalledTimes(1)
    ticker.land(false)
    expect(c.nodes).toHaveLength(4)
    expect(c.nodes[3].buffer).toBe(lock.buffer)
  })

  it('cancels pending teeth before suspension and resumes without replaying them', async () => {
    ticker.unlock()
    await new Promise(resolve => setTimeout(resolve, 0))
    const c = contexts[0]
    ticker.demo({ kind: 'wind', t: 1, from: 0, to: 1, seconds: 5 }, .98, 1, .05)
    expect(c.nodes).toHaveLength(7)
    tab.hidden = true; ticker.visible()
    expect(c.state).toBe('suspended')
    for (const node of c.nodes) {
      expect(node.at).toBeGreaterThan(c.currentTime)
      expect(node.stop).toHaveBeenCalledTimes(1)
      expect(node.disconnect).toHaveBeenCalledTimes(1)
      expect(node.onended).toBeNull()
    }
    tab.hidden = false; ticker.visible()
    expect(c.state).toBe('running')
    expect(c.nodes).toHaveLength(7)
    ticker.land(true)
    expect(c.nodes).toHaveLength(8)
  })

  it('invalidates a pending confirmation on retry, rapid mute and disposal', async () => {
    ticker.unlock(true); ticker.quiet()
    await Promise.resolve()
    expect(contexts[0].nodes).toHaveLength(0)
    ticker.unlock(true); ticker.close(); ticker.unlock(true)
    await Promise.resolve()
    expect(contexts[0].state).toBe('closed')
    expect(contexts[0].nodes).toHaveLength(0)
    // A new clock cannot replay a confirmation while the pack is decoding.
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(contexts[1].nodes).toHaveLength(0)
    ticker.unlock(true)
    await Promise.resolve()
    expect(contexts[1].nodes).toHaveLength(1)
    ticker.close(); ticker.close()
    expect(contexts[1].nodes[0].disconnect).toHaveBeenCalledTimes(1)
  })
})
