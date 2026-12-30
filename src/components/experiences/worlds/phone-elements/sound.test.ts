import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { jump, refit, settleFocus, testFocus } from './model'
import { Knocks } from './sound'

// A silent recording of the Web Audio graph. Pending future notes remain
// live until the player explicitly disconnects them, as on a suspended clock.
class NodeTrace {
  connect<T>(next: T) { return next }
  disconnect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
  onended: (() => void) | null = null
  gain = {
    value: 0, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
  }
  frequency = { value: 0, setTargetAtTime: vi.fn() }
  Q = { value: 0 }
  playbackRate = { value: 1 }
}
class AudioTrace {
  state = 'running'
  currentTime = 1
  sampleRate = 32
  destination = {}
  sources: NodeTrace[] = []
  constructor() { contexts.push(this) }
  createGain() { return new NodeTrace() }
  createBiquadFilter() { return new NodeTrace() }
  createBuffer() { return { getChannelData: () => new Float32Array(this.sampleRate) } }
  createBufferSource() { const node = new NodeTrace(); this.sources.push(node); return node }
  createOscillator() { return this.createBufferSource() }
  async decodeAudioData() { return { duration: 3 } }
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
  get voices() { return this.sources.filter(n => n.onended !== null) }
}
const contexts: AudioTrace[] = []
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })))
})
const loaded = () => new Promise<void>(done => setTimeout(done, 0))
afterEach(() => { vi.unstubAllGlobals(); contexts.length = 0 })
const silent = { ring: false, tap: 0, pull: 0, fall: 0, crack: 0 }

describe('phone sound lifetime', async () => {
  it('does not strike the initial pile and gives one contact for a change of pile', () => {
    const postMessage = vi.fn()
    vi.stubGlobal('window', { ShapeOfWorldApp: { postMessage } })
    const player = new Knocks()
    const rocks = jump({ kind: 'quarry', id: 'sort' }, false)
    player.follow(silent, rocks)
    expect(postMessage).not.toHaveBeenCalled()
    rocks.ore = 1
    player.follow(silent, rocks)
    player.follow(silent, rocks)
    expect(postMessage).toHaveBeenCalledOnce()
    expect(JSON.parse(postMessage.mock.calls[0][0]).payload.kind).toBe('tap')
    player.dispose()
  })

  it('cancels the old ring, crack and falling parts on jumps, mute, resume and disposal', async () => {
    vi.stubGlobal('window', { AudioContext: AudioTrace })
    const player = new Knocks()
    const call = jump({ kind: 'remove', id: 'nd' }, false)
    player.follow({ ...silent, ring: true }, call)
    expect(contexts).toHaveLength(0)
    player.start()
    await loaded()
    const c = contexts[0]
    player.follow({ ...silent, ring: true }, call)
    const ring = c.voices
    expect(ring.length).toBeGreaterThan(2)
    call.gone = true
    player.follow({ ...silent, ring: true }, call)
    expect(c.voices).toHaveLength(0)
    expect(ring.every(node => node.disconnect.mock.calls.length === 1)).toBe(true)
    const glass = jump({ kind: 'remove', id: 'k' }, false)
    player.follow({ ...silent, crack: 1 }, glass)
    const crack = c.voices
    expect(crack).toHaveLength(1)
    const solder = jump({ kind: 'remove', id: 'sn' }, false)
    player.follow({ ...silent, fall: 1 }, solder)
    expect(crack.every(node => node.onended === null)).toBe(true)
    const fall = c.voices
    expect(fall).toHaveLength(1)
    player.setOn(false)
    expect(c.voices).toHaveLength(0)
    expect(fall.every(node => node.stop.mock.calls.length > 0)).toBe(true)
    player.start()
    player.follow({ ...silent, fall: 1 }, solder)
    expect(contexts).toHaveLength(1)
    expect(c.voices).toHaveLength(0)
    player.dispose(); player.dispose(); player.start()
    expect(contexts).toHaveLength(1)
    expect(c.state).toBe('closed')
    expect(c.sources.every(n => n.stop.mock.calls.length >= 1)).toBe(true)
  })

  it('never leaves a fan or fixed motor tone running at a steady setting', async () => {
    vi.stubGlobal('window', { AudioContext: AudioTrace })
    const player = new Knocks()
    const l = jump({ kind: 'intro' }, false)
    player.start()
    for (let i = 0; i < 80; i++) {
      contexts[0].currentTime += .5
      player.follow(silent, { ...l, mode: 'open', part: 'motor', drive: 1 })
    }
    expect(contexts[0].sources).toHaveLength(0)
    player.dispose()
  })

  it('clicks on lens travel, never on an unfulfilled focus command', async () => {
    vi.stubGlobal('window', { AudioContext: AudioTrace })
    const player = new Knocks()
    const l = testFocus(jump({ kind: 'intro' }, false))
    player.start()
    await loaded()
    const c = contexts[0]
    player.follow(silent, l)
    c.voices.forEach(n => n.onended?.())
    for (const drive of [.1, .4, .75, 1]) {
      l.drive = drive
      c.currentTime += .1
      player.follow(silent, l)
      expect(c.voices).toHaveLength(0)
    }
    l.probe = 'magnet'
    refit(l)
    settleFocus(l, .15)
    player.follow(silent, l)
    expect(c.voices).toHaveLength(0)
    c.currentTime += .45
    settleFocus(l, .45)
    player.follow(silent, l)
    expect(c.voices).toHaveLength(1)
    for (let i = 0; i < 4; i++) player.follow(silent, l)
    expect(c.voices).toHaveLength(1)
    player.dispose()
    expect(c.voices).toHaveLength(0)
  })

  it('never replays a refit or slider change that happened while muted', async () => {
    vi.stubGlobal('window', { AudioContext: AudioTrace })
    const player = new Knocks()
    player.start()
    await loaded()
    const c = contexts[0]
    const l = testFocus(jump({ kind: 'intro' }, true))
    player.follow(silent, l)
    player.setOn(false)
    refit(l, true)
    player.follow(silent, l)
    player.start()
    c.currentTime += .1
    player.follow(silent, l)
    expect(c.voices).toHaveLength(0)
    l.drive = .75
    player.follow(silent, l)
    expect(c.voices).toHaveLength(1)
    player.setOn(false)
    l.drive = .25
    player.follow(silent, l)
    player.start()
    c.currentTime += .1
    player.follow(silent, l)
    expect(c.voices).toHaveLength(0)
    player.dispose()
  })

  it('keeps only the current pile audible during a rapid jump down the bench', async () => {
    vi.stubGlobal('window', { AudioContext: AudioTrace })
    const player = new Knocks()
    player.start()
    await loaded()
    const c = contexts[0]
    for (let index = 0; index <= 22; index++) {
      const previous = c.voices
      player.follow(silent, jump({ kind: 'weight', index }, false))
      expect(previous.every(n => n.onended === null)).toBe(true)
      expect(c.voices.length).toBeLessThanOrEqual(2)
    }
    player.dispose()
  })
})
