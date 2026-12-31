import { afterEach, describe, expect, it, vi } from 'vitest'
import { rideSeconds } from './mission'
import { VoyageSound } from './sound'
import { handover } from './lander'
import { pilotMix, rideMix } from './soundscape'

/** Track Web Audio scheduling without playing anything in the test runner. */
function cockpit() {
  const files = { cabin: 'cabin', ascent: 'ascent', engine: 'engine', hardware: 'hardware', launch: 'launch', landing: 'landing' }
  const decoded = new Map<string, Float32Array>()
  const started: { id: string; offset: number; stop: ReturnType<typeof vi.fn> }[] = []
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() })
  const connect = (to: unknown) => to
  const close = vi.fn(async () => {})
  const ctx = {
    state: 'running', currentTime: 0, destination: {}, close,
    createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
      // The engine is the only short recording that needs a longer loop.
      const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
      decoded.set('engine', data[0])
      return { id: 'engine', length, sampleRate, numberOfChannels, duration: length / sampleRate, getChannelData: (i: number) => data[i] }
    },
    createGain: () => ({ gain: param(), connect, disconnect: vi.fn() }),
    createBiquadFilter: () => ({ frequency: param(), Q: param(), connect, disconnect: vi.fn() }),
    createStereoPanner: () => ({ pan: param(), connect, disconnect: vi.fn() }),
    createDynamicsCompressor: () => ({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect }),
    createBufferSource: () => ({
      buffer: { id: '' }, connect, disconnect: vi.fn(), playbackRate: param(), stop: vi.fn(),
      start(_when: number, offset: number) { started.push({ id: this.buffer.id, offset, stop: this.stop }) },
    }),
    decodeAudioData: async (id: string) => {
      const data = new Float32Array(8000).map((_, i) => .12 + Math.sin(i * .5) * .22)
      decoded.set(id, data)
      return { id, duration: id === 'landing' ? 45.1 : 24.8, length: data.length, sampleRate: 8000, numberOfChannels: 1, getChannelData: () => data }
    },
  }
  const fetch = vi.fn(async (id: string) => ({ ok: true, arrayBuffer: async () => id }))
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('window', { AudioContext: class { constructor() { return ctx } } })
  vi.stubGlobal('document', { hidden: false })
  const player = new VoyageSound(files)
  const step = (seconds: number) => player.update(rideMix(seconds / rideSeconds, false, false))
  // Let fetch and decode promises settle without advancing the playhead.
  const loaded = () => new Promise<void>(resolve => setTimeout(resolve, 0))
  return { started, ctx, player, step, fetch, loaded, decoded }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('mission audio lifecycle', () => {
  it('bounds decoded engine and cabin peaks without normalizing the archive voice', async () => {
    const { player, step, loaded, decoded } = cockpit()
    player.start()
    step(5)
    await loaded()
    for (const id of ['engine', 'ascent', 'cabin']) {
      const channel = decoded.get(id)!
      expect(Math.max(...channel.map(Math.abs))).toBeLessThan(.02)
      expect(Math.abs(channel[0]) + Math.abs(channel.at(-1)!)).toBe(0)
    }
    expect(decoded.get('engine')!.length).toBeGreaterThan(8000)
    expect(Math.max(...decoded.get('launch')!)).toBeGreaterThan(.3)
    player.dispose()
  })

  it('plays only after a gesture, silences all three layers on mute and resumes in sync', async () => {
    const { player, ctx, step, fetch, loaded, started } = cockpit()
    step(5)
    expect(fetch).not.toHaveBeenCalled()
    player.start()
    step(5)
    await loaded()
    step(5)
    expect(started.map(s => s.id)).toEqual(['launch', 'cabin', 'ascent', 'engine'])
    expect(started[0].offset).toBeCloseTo(4.55)
    player.mute()
    for (const s of started) expect(s.stop).toHaveBeenCalledWith()
    step(9)
    expect(started).toHaveLength(4)
    player.start()
    step(9)
    expect(started[4].offset).toBeCloseTo(8.55)
    player.update(null)
    for (const s of started) expect(s.stop).toHaveBeenCalledOnce()
    player.dispose()
    expect(ctx.close).toHaveBeenCalledOnce()
    player.start()
    step(19)
    expect(started).toHaveLength(8)
  })

  it('stops old sources immediately even when the hidden tab has frozen its audio clock', async () => {
    const { player, ctx, step, loaded, started } = cockpit()
    player.start()
    step(5)
    await loaded()
    step(5)
    expect(started.length).toBeGreaterThan(0)
    ctx.state = 'suspended'
    player.mute()
    for (const s of started) expect(s.stop).toHaveBeenCalledWith()
    player.dispose()
  })

  it.each([0.98, 1.02])('keeps the landing report continuous with an audio clock at %sx', async speed => {
    const { player, step, loaded, started, ctx } = cockpit()
    player.start()
    const start = 170.02
    let t = start
    step(t)
    await loaded()
    step(t)
    let largestError = 0
    for (let frame = 0; t < 215.4; frame++) {
      const dt = frame % 2 ? 0.1 : 1 / 60
      ctx.currentTime += dt * speed
      t += player.spokenStep(dt)
      step(t)
      largestError = Math.max(largestError, Math.abs(ctx.currentTime - (t - start)))
    }
    expect(largestError).toBeLessThan(0.04)
    expect(started.filter(s => s.id === 'landing')).toHaveLength(1)
    expect(player.spokenStep(0.1)).toBe(0.1)
    player.dispose()
  })

  it('does not retrigger the end of the landing recording when the audio clock is ahead', async () => {
    const { player, step, loaded, started, ctx } = cockpit()
    player.start()
    step(214.8)
    await loaded()
    step(214.8)
    for (let i = 1; i <= 6; i++) {
      ctx.currentTime = 0.28 + 0.05 * i
      step(214.8 + i * 0.05)
    }
    expect(started.filter(s => s.id === 'landing')).toHaveLength(1)
    player.dispose()
  })

  it('keeps the demo bed on a slow frame and never stacks reports after retry', async () => {
    const { player, loaded, started, ctx } = cockpit()
    player.start()
    const f = handover()
    const mix = (reply = -1) => player.update(pilotMix(f, true, reply, false, 0, true))
    mix()
    await loaded()
    mix()
    f.time = .3
    ctx.currentTime = .1
    mix()
    expect(started.filter(t => t.id === 'engine')).toHaveLength(1)
    f.state = 'down'
    mix(.5)
    const old = started.filter(t => t.id === 'landing')
    expect(old).toHaveLength(1)
    player.pilotSession(true)
    expect(old[0].stop).toHaveBeenCalledOnce()
    mix(.5)
    expect(started.filter(t => t.id === 'landing')).toHaveLength(1)
    player.pilotSession(false)
    mix(.5)
    expect(started.filter(t => t.id === 'landing')).toHaveLength(2)
    player.dispose()
  })

  it('keeps ambience under a missing voice and throttles requests for a failed asset', async () => {
    const { player, step, loaded, started, fetch } = cockpit()
    fetch.mockImplementation(async id => ({ ok: id !== 'launch', arrayBuffer: async () => id }))
    player.start()
    step(6)
    await loaded()
    for (let i = 1; i <= 8; i++) { step(6 + i * 0.05); await loaded() }
    expect(fetch.mock.calls.filter(([id]) => id === 'launch')).toHaveLength(1)
    expect(started.map(s => s.id)).toEqual(['cabin', 'ascent', 'engine'])
    player.dispose()
  })
})
