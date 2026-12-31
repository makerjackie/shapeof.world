import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { worldContacts } from '~/lib/app-bridge'
import { SITE_BGM_VOLUME } from '~/lib/site-bgm'
import { holdWorldAudio, resetWorldPlaybackForTests, isWorldPaused, installWorldPlaybackGuards, setWorldAudioMuted } from '~/lib/world-playback'
import { Transport, useAudioTransport, usePausedAudio } from './world-kit'
import { Sound as LastDay, type Hearing } from './worlds/last-day/sound'
import { BronzeVoice } from './worlds/bianzhong/sound'
import { createAirportSound } from './worlds/airport/sound'
import { buildSound, createFlybyAudio } from './worlds/black-hole-flyby/black-hole-flyby-audio'
import { Ear } from './worlds/brain-writing/sound'
import { CitySound } from './worlds/city-cutaway/sound'
import { useCarSound } from './worlds/electric-car/sound'
import { PaperSound } from './worlds/follow-the-money/sound'
import { Voice } from './worlds/fourier/sound'
import { useFlightSound } from './worlds/global-flight-network/sound'
import { chest } from './worlds/heartbeat/sound'
import { CompoundSound } from './worlds/inside-a-neighborhood/sound'
import { Sound as Lock } from './worlds/lock/sound'
import { CardSound } from './worlds/periodic-table/card-sound'
import { Ambience } from './worlds/qingming-scroll/sound'
import { useSolarAudio } from './worlds/solar-system/sound'
import { MarketSound } from './worlds/supermarket/sound'
import { useFoley as useTeethFoley } from './worlds/teeth/foley'
import { TideSound } from './worlds/tidal-disruption/sound'
import { Sound as Swarm, type SoundFrame } from './worlds/bee-swarm/sound'
import { createSound as paperSounds } from './worlds/complex-mapping/sound'
import { Buzz } from './worlds/flybody/buzz'
import { CRUISE_HZ, FIRST_HZ } from './worlds/flybody/model'
import { CoastSound } from './worlds/mandelbrot-zoom/sound'
import { Foley } from './worlds/tunnel-shield/sound'
import { arrival, Journey } from './worlds/tunnel-shield/journey'
import { ambience } from './worlds/wormhole/ambience'
import { engineAudio, Rattle } from './worlds/turbofan-engine/rattle'
import { UkulelePlayer } from './worlds/ukulele/ukulele-audio'
import { ShoreSound } from './worlds/aurora/sound'
import { makeFoley } from './worlds/digestion/foley'
import { Ground } from './worlds/earthquake/sound'
import { ShadowSound } from './worlds/eclipses/sound'
import { Sound as Cell } from './worlds/ev-battery/sound'
import { Sound as Flight } from './worlds/flight/sound'
import { RoomSound } from './worlds/fourth-dimension/sound'
import { WeatherSound } from './worlds/frontscope/sound'
import { CabinSound } from './worlds/light-speed/sound'
import { Taps } from './worlds/photon/sound'
import { createDescent } from './worlds/rocket-landing/descent'
import { sound as rocket } from './worlds/rocket-landing/sound'
import { setScoreGain } from './worlds/starry-night/village/score'
import { Sound as Scale } from './worlds/scale-of-everything/sound'
import { Air } from './worlds/snowflake/sound'
import { Sound as Volcano, ventMix } from './worlds/volcano/sound'

// Inspect what is actually scheduled, including sources connected to an
// initially silent gain. No speaker or Web Audio implementation required.
class Param {
  value = 1
  scheduled: number[] = []
  cancelScheduledValues() { return this }
  setValueAtTime(v: number) { this.scheduled.push(v); this.value = v; return this }
  setTargetAtTime = this.setValueAtTime
  linearRampToValueAtTime = this.setValueAtTime
  exponentialRampToValueAtTime = this.setValueAtTime
}
class Node {
  gain = new Param()
  frequency = new Param()
  playbackRate = new Param()
  pan = new Param()
  Q = new Param()
  threshold = new Param()
  ratio = new Param()
  knee = new Param()
  attack = new Param()
  release = new Param()
  delayTime = new Param()
  type = ''
  buffer?: AudioBuffer
  loop = false
  disconnected = false
  setPeriodicWave() {}
  started = false
  stopped = false
  connect(target: Node) { return target }
  disconnect() { this.disconnected = true }
  addEventListener() {}
  offset = 0
  stopAt?: number
  start(_time?: number, offset = 0) { this.started = true; this.offset = offset }
  stop(time?: number) { this.stopped = true; this.stopAt = time }
}
let ctx: Probe
class Probe {
  currentTime = 1
  sampleRate = 24000
  state = 'running'
  destination = new Node()
  sources: Node[] = []
  tones: Node[] = []
  gains: Node[] = []
  filters: Node[] = []
  constructor() { ctx = this }
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
  async decodeAudioData() { return this.createBuffer(1, 8000, 8000) }
  createGain() { const n = new Node(); this.gains.push(n); return n }
  createBufferSource() { const n = new Node(); this.sources.push(n); return n }
  createOscillator() { const n = new Node(); this.tones.push(n); return n }
  createBiquadFilter() { const n = new Node(); this.filters.push(n); return n }
  createConvolver() { return new Node() }
  createDelay() { return new Node() }
  createWaveShaper() { return new Node() }
  createPeriodicWave() { return {} }
  createStereoPanner() { return new Node() }
  createChannelSplitter() { return new Node() }
  createDynamicsCompressor() { return new Node() }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
    return { numberOfChannels, length, sampleRate, duration: length / sampleRate, getChannelData: (i: number) => data[i] }
  }
  levels() { return this.gains.map(n => n.gain.value) }
}

const dispose: (() => void)[] = []
/** The sound is turned down before its clock stops. */
const quiet = () => new Promise((done) => setTimeout(done, 170))
beforeEach(() => {
  vi.stubGlobal('AudioContext', Probe)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})
afterEach(() => {
  while (dispose.length) dispose.pop()!()
  resetWorldPlaybackForTests()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mount<T>(hook: () => T) {
  const root = createRoot(document.createElement('div'))
  let value: T
  function Harness() { value = hook(); return null }
  const render = () => {
    act(() => root.render(createElement(Harness)))
    return value!
  }
  dispose.push(() => act(() => root.unmount()))
  render()
  return render
}

function samplesReady() {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })))
  vi.spyOn(Probe.prototype, 'decodeAudioData').mockImplementation(async function (this: Probe) {
    const buffer = this.createBuffer(1, 32000, 1000)
    buffer.getChannelData(0).fill(.38)
    return buffer
  })
  return () => new Promise<void>(resolve => setTimeout(resolve, 0))
}

/** jsdom events are untrusted. Exercise the exact installed gesture handler. */
function gesture(target: Window | Document = document, event = 'pointerup') {
  const spy = vi.spyOn(target, 'addEventListener')
  return () => {
    const listeners = spy.mock.calls.filter(([type]) => type === event)
    expect(listeners.length).toBeGreaterThan(0)
    const listener = listeners.at(-1)![1] as EventListener
    listener({ isTrusted: true } as Event)
    expect(ctx.state).toBe('running')
  }
}

describe('continuous sound vs one-shot feedback', () => {
  it('preserves the original gain of the site music', () => {
    expect(SITE_BGM_VOLUME).toBe(.28)
  })

  it('does not play the stomach cycle, a pulse or breathing on a timer', async () => {
    const ready = samplesReady()
    const foley = makeFoley()
    foley.enable(true)
    await ready()
    for (const beat of ['stomach', 'blood', 'fates', 'breath']) {
      for (let i = 0; i < 800; i++) {
        ctx.currentTime += .05
        foley.update({ beat, age: i / 20, dt: .05, returning: true } as Parameters<typeof foley.update>[0])
      }
    }
    expect(ctx.sources).toHaveLength(0)
    foley.cue('pick')
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].loop).toBe(false)
    foley.stop()
    expect(ctx.sources[0].stopped).toBe(true)
    foley.dispose()
  })

  it('starts a padded shore loop on the coast and stops it in space, without an aurora chord', async () => {
    const ready = samplesReady()
    const s = new ShoreSound()
    s.start()
    await ready()
    s.update({ height: 0, sea: true, glow: 1 })
    const shore = ctx.sources[0]
    expect(shore).toMatchObject({ loop: true, loopStart: .075, stopped: false })
    expect(ctx.levels()[0]).toBe(1)
    s.update({ height: 1, sea: true, glow: .1 })
    expect(ctx.levels()[0]).toBeLessThan(.4)
    s.update({ height: 99, sea: true, glow: 1 })
    expect(shore.stopped).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    s.setOn(false)
    s.dispose()
    expect(ctx.state).toBe('closed')
  })

  it('leaves the surf and the observation bell on Earth and has no totality chord', async () => {
    const ready = samplesReady()
    const s = new ShadowSound()
    s.start()
    await ready()
    s.update({ where: 'ground', sea: true, light: 0, deep: 1 })
    const shadow = ctx.levels()[0]
    expect(shadow).toBeGreaterThan(.5)
    s.update({ where: 'ground', sea: true, light: 1, deep: 0 })
    expect(ctx.levels()[0]).toBeGreaterThan(1.35 * shadow)
    s.bell(true)
    expect(ctx.sources).toHaveLength(2)
    s.update({ where: 'moon', sea: false, light: 0, deep: 1 })
    s.bell(true)
    expect(ctx.sources).toHaveLength(2)
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources.every(t => t.stopped)).toBe(true)
    s.dispose()
  })

  it('holds a fixed wind at fixed speed in a stall, with the engine on the same clock', async () => {
    const ready = samplesReady()
    const s = new Flight()
    s.start()
    await ready()
    const levels = Array.from({ length: 80 }, (_, i) => {
      ctx.currentTime = i / 2
      s.update({ wind: .4, torn: 1, engine: 0, turning: 0 })
      return ctx.levels()[1]
    })
    expect(new Set(levels).size).toBe(1)
    expect(ctx.levels()[2]).toBe(0)
    s.update({ wind: .5, torn: 0, engine: 1, turning: 1 })
    expect(ctx.levels()[2]).toBeGreaterThan(3.5 * levels[0])
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources).toHaveLength(1)
    s.dispose()
  })

  it('only plays air while snow is falling, with a separate crystal contact', async () => {
    const ready = samplesReady()
    const s = new Air()
    s.start()
    await ready()
    s.update(1)
    expect(ctx.sources[0]).toMatchObject({ loop: true, loopStart: .075 })
    expect(ctx.levels()[0]).toBe(1)
    s.update(.55)
    expect(ctx.levels()[0]).toBe(0)
    s.chime(-10, .75)
    expect(ctx.sources[1].loop).toBe(false)
    s.chime(-10, .75)
    expect(ctx.sources).toHaveLength(2)
    s.chime(-15, .75)
    expect(ctx.sources).toHaveLength(3)
    s.dispose()
    expect(ctx.sources.every(x => x.stopped)).toBe(true)
  })

  it.each([RoomSound, CabinSound, Scale])('%s has no persistent sound on activation', Sound => {
    const s = new Sound()
    s.start()
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources).toHaveLength(0)
    s.dispose()
  })

  it('removes the village score including the reverb within one short release', () => {
    const master = { cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() }
    setScoreGain(master as unknown as AudioParam, 1, .4)
    expect(master.setTargetAtTime.mock.calls[0][0]).toBeCloseTo(.4)
    setScoreGain(master as unknown as AudioParam, 2, 0)
    expect(master.cancelScheduledValues).toHaveBeenLastCalledWith(2)
    expect(master.setTargetAtTime).toHaveBeenLastCalledWith(0, 2, .002)
  })

  it('cuts a scale chord on halt, allows the next turn and cancels tails on mute', () => {
    const scale = new Scale()
    scale.start()
    scale.step(1, 1)
    expect(ctx.tones).toHaveLength(4)
    scale.hush()
    expect(ctx.levels().slice(-4)).toEqual([0, 0, 0, 0])
    scale.step(2, 1)
    expect(ctx.tones).toHaveLength(8)
    scale.setOn(false)
    expect(ctx.levels().every(v => v === 0)).toBe(true)
    ctx.currentTime += 1
    scale.step(3, 1)
    expect(ctx.tones).toHaveLength(8)
    scale.dispose()
  })

  it('has no proton hum or energy-dependent oscillators', () => {
    const weight = readFileSync(join(process.cwd(), 'src/components/experiences/worlds/standard-model/weight/Weight.tsx'), 'utf8')
    expect(weight).not.toMatch(/new (Hum|AudioContext)|from '.\/hum'/)
  })

  it('makes only one short contact on a battery step, even in winter', async () => {
    const ready = samplesReady()
    const s = new Cell()
    s.start()
    await ready()
    for (const step of ['winter', 'winter', 'module']) {
      s.update({ step, temp: -20 } as Parameters<Cell['update']>[0], 0)
    }
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0]).toMatchObject({ started: true, loop: false })
    expect(ctx.tones).toHaveLength(0)
    s.setOn(false)
    expect(ctx.sources[0].stopped).toBe(true)
    s.dispose()
  })

  it('leaves the photon detector quiet until the first arrival', () => {
    const s = new Taps()
    s.start()
    s.update(.1)
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.levels().slice(1)).toEqual([0])
    const loop = ctx.sources.find(n => n.loop)!.buffer!
    expect(loop.duration).toBeGreaterThan(10)
    expect(loop.getChannelData(0)[0]).toBe(0)
    const previous = ctx.gains.length
    s.land(1, .5)
    const attack = Math.max(...ctx.gains.slice(previous).flatMap(n => n.gain.scheduled))
    expect(attack).toBeGreaterThan(.1)
    expect(attack).toBeCloseTo(.28 / 1.16)
    expect(ctx.tones.length).toBeGreaterThan(0)
    expect(ctx.tones.every(t => t.stopped)).toBe(true)
  })

  it('creates no oscillator or audio request before the first rocket gesture', () => {
    const request = vi.fn()
    vi.stubGlobal('fetch', request)
    const r = rocket()
    expect(request).not.toHaveBeenCalled()
    r.dispose()
  })

  it('silences the held rocket flight without muting the sea after landing', async () => {
    const ready = samplesReady()
    const unlock = gesture(window, 'pointerdown')
    const r = rocket()
    unlock()
    await ready()
    expect(ctx.tones).toHaveLength(0)
    r.syncPause(false, 'drop', false)
    expect(ctx.state).toBe('suspended')
    r.syncPause(true, 'drop', true)
    expect(ctx.state).toBe('suspended')
    r.syncPause(false, 'drop', true)
    expect(ctx.state).toBe('running')
    r.syncPause(false, 'drop', false)
    r.syncPause(false, 'home', false)
    expect(ctx.state).toBe('running')
    r.dispose()
  })

  it('plays three distinct cooling contacts, with no repeats after a pause', async () => {
    const ready = samplesReady(), unlock = gesture(window, 'pointerdown')
    const audio = rocket()
    dispose.push(audio.dispose)
    unlock()
    await ready()
    const run = createDescent().ideal
    const home = { chapter: 'home' as const, run, offset: 0, time: run.outcomeTime + 1 }
    audio.update(home, false, 1)
    audio.update(home, false, 1)
    const clicks = ctx.sources.filter(n => !n.loop)
    expect(clicks).toHaveLength(3)
    expect(clicks[0].offset).not.toEqual(clicks[1].offset)
    expect(clicks[1].offset).not.toEqual(clicks[2].offset)
    expect(ctx.levels().filter(x => x > .92 && x < 1.02)).toHaveLength(3)
    const release = holdWorldAudio()
    expect(clicks.every(n => n.stopped)).toBe(true)
    release()
    audio.update(home, false, 1)
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(3)
  })

  it('preserves the earthquake dynamic range and stops even scheduled knocks', async () => {
    const ready = samplesReady()
    const s = new Ground()
    s.start()
    await ready()
    s.level(.2)
    const tremor = ctx.levels()[0]
    s.level(1)
    expect(ctx.levels()[0]).toBeGreaterThan(tremor * 4.5)
    expect(ctx.levels()[0]).toBe(1)
    s.crack(7.6)
    s.creak(.55)
    s.knock()
    expect(ctx.sources.filter(s => !s.loop)).toHaveLength(5)
    expect(ctx.tones).toHaveLength(0)
    s.setOn(false)
    expect(ctx.sources.every(s => s.stopped)).toBe(true)
    s.dispose()
  })

  it('attenuates both weather channels indoors and cancels the delayed thunder', async () => {
    const ready = samplesReady()
    const s = new WeatherSound()
    s.start()
    await ready()
    s.update(1, .7, false)
    const [, wind, rain] = ctx.levels()
    expect(rain).toBeGreaterThan(1)
    s.update(0, .7, true)
    expect(ctx.levels()[1]).toBeLessThan(wind * .3)
    expect(ctx.levels()[2]).toBe(0)
    s.thunder(.9)
    expect(ctx.sources).toHaveLength(2)
    s.stop()
    expect(ctx.sources.every(t => t.stopped)).toBe(true)
  })

  it('plays one rolling peal per cluster and keeps lightning off the eruption attack', async () => {
    const ready = samplesReady()
    const s = new Volcano()
    s.start()
    await ready()
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    s.thunder()
    for (let t = 100; t <= 2400; t += 100) {
      now.mockReturnValue(t)
      s.thunder()
    }
    expect(ctx.sources).toHaveLength(1)
    now.mockReturnValue(3100)
    s.thunder()
    expect(ctx.sources).toHaveLength(2)
    s.bang()
    s.thunder()
    expect(ctx.sources).toHaveLength(3)
    expect(ctx.sources.map(n => n.stopped)).toEqual([true, true, false])
    s.dispose()
  })

  it('keeps a sealed volcano steady without triggering imaginary bubbles', async () => {
    const ready = samplesReady()
    const s = new Volcano()
    s.start()
    await ready()
    const levels = Array.from({ length: 120 }, (_, i) => {
      ctx.currentTime = i / 3
      s.update({ rumble: .3, bubbles: .9, hiss: .1 })
      return ctx.levels().slice(1).join()
    })
    expect(new Set(levels).size).toBe(1)
    const sealed = ventMix({ rumble: .12, hiss: 0, bubbles: 0 })
    s.update({ rumble: 1, bubbles: 0, hiss: 0 })
    expect(ventMix({ rumble: 1, hiss: 0, bubbles: 0 }).level).toBeGreaterThan(6 * sealed.level)
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].loop).toBe(true)
    s.dispose()
    expect(ctx.tones).toHaveLength(0)
  })
})

describe('sound sources follow the picture', () => {
  it('feels the cabin seal while muted, only on crossing and without starting a clock', () => {
    const postMessage = vi.fn(), clock = vi.fn()
    vi.stubGlobal('ShapeOfWorldApp', { postMessage })
    vi.stubGlobal('AudioContext', clock)
    const s = createFlybyAudio()
    const report = (inside: number) => s.hear({ inside, away: 50, speed: 0, engine: 0, rush: 0 })
    report(1)
    report(0)
    expect(postMessage).not.toHaveBeenCalled()
    report(.6)
    report(1)
    expect(postMessage).toHaveBeenCalledOnce()
    expect(JSON.parse(postMessage.mock.calls[0][0])).toMatchObject({ type: 'haptic', payload: { kind: 'tap', strength: .62 } })
    expect(clock).not.toHaveBeenCalled()
    s.dispose()
  })

  it('does not repeat a warning or add a sustained tone during takeoff', async () => {
    const s = createAirportSound()
    expect(await s.enable()).toBe(true)
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += .1
      s.update({ zone: 'takeoff', motion: 1, proximity: 1, power: 1 })
    }
    expect(ctx.sources.length).toBeGreaterThan(0)
    expect(ctx.sources.every(n => n.loop)).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    s.update({ zone: 'takeoff', motion: 0, proximity: 1, power: 1 })
    expect(ctx.levels()[1]).toBe(0)
    s.mute()
    expect(ctx.state).toBe('suspended')
    expect(ctx.levels()[0]).toBe(0)
    s.dispose()
  })

  it('keeps the black hole silent outside the ship even at maximum lensing', async () => {
    const ready = samplesReady()
    const c = new Probe() as unknown as AudioContext
    const s = buildSound(c, c.destination)
    await ready()
    const orbit = { away: 3, speed: .7, rush: 1, lens: 1, engine: 0, inside: 0 }
    s.hear({ ...orbit, engine: 1 })
    expect(ctx.levels().every(v => !v)).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    s.hear({ ...orbit, inside: 1 })
    expect(ctx.levels()[0]).toBeGreaterThan(0)
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    s.hear({ ...orbit, inside: 1, engine: 1 })
    expect(ctx.levels().slice(-2)).toEqual([1, 1])
    expect(ctx.sources.filter(n => n.loop)).toHaveLength(1)
    s.hear(orbit)
    expect(ctx.sources.every(n => n.stopped)).toBe(true)
    s.stop()
  })

  it('does not play a pump tone, glug or passing car in a stationary tap view', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const audio = new CitySound()
    dispose.push(audio.listen())
    unlock()
    await ready()
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += .1
      audio.update({ scene: 'tap', distance: 55, waterFlow: .8, pump: 1, action: 1 })
    }
    expect(ctx.sources.length).toBeGreaterThan(0)
    expect(ctx.sources.every(s => s.loop)).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    audio.muteUntilNextFrame()
    expect(ctx.sources.every(n => n.stopped)).toBe(true)
  })

  it('splashes at each axle crossing in rain, never on a dry street or a time jump', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const audio = new CitySound()
    dispose.push(audio.listen())
    unlock()
    await ready()
    for (const depth of [0, .011]) {
      for (let distance = 0; distance <= 6; distance += .25) {
        audio.update({ scene: 'storm', distance, depth, rain: depth ? .9 : 0 })
      }
      expect(ctx.sources.filter(n => !n.loop)).toHaveLength(depth ? 2 : 0)
    }
    audio.update({ scene: 'storm', distance: 151, depth: .011 })
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(2)
  })

  it('marks only the start of a continuous tooth section and still identifies each new layer', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const { play } = mount(useTeethFoley)()
    unlock()
    await ready()
    let time = 0
    vi.spyOn(performance, 'now').mockImplementation(() => time)
    for (; time < 2000; time += 16) play('slice')
    expect(ctx.sources).toHaveLength(1)
    play('enamel')
    play('dentin')
    time += 350
    play('slice')
    expect(ctx.sources).toHaveLength(4)
  })

  it('tracks the train across the platform without pumping up the rail level in each pass', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const audio = new CitySound()
    dispose.push(audio.listen())
    unlock()
    await ready()
    function move(scene: string) {
      const power = []
      for (let i = -60; i <= 60; i++) {
        ctx.currentTime += .125
        audio.update({ scene, train: i, distance: 55 })
        power.push(ctx.levels().slice(1, 3).reduce((sum, v) => sum + v * v, 0))
      }
      return power
    }
    const platform = move('metro')
    expect(Math.min(...platform)).toBeGreaterThan(0)
    expect(Math.max(...platform)).toBeLessThan(1.3 * Math.min(...platform))
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    const street = move('street')
    expect(ctx.sources.filter(n => !n.loop && !n.stopped)).toHaveLength(0)
    expect(Math.max(...street)).toEqual(Math.min(...street))
  })

  it('uses a steady summer courtyard without an idling pump and plays only one contact per footstep', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const audio = new CompoundSound()
    dispose.push(audio.listen())
    unlock()
    await ready()
    const frame = { step: 'night' as const, hour: 21, car: 0, inside: false, rain: 0, ride: 0, pump: 0, power: 1, foot: -1, paused: false }
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += .1
      audio.update(frame)
    }
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources.every(n => n.loop)).toBe(true)
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.levels().slice(1)).toEqual([1, 0])
    audio.update({ ...frame, foot: 1 })
    audio.update({ ...frame, foot: 1 })
    expect(ctx.sources.filter(s => !s.loop)).toHaveLength(1)
    audio.update({ ...frame, step: 'water', pump: 1 })
    expect(ctx.levels()[2]).toBeCloseTo(.85)
  })

  it('moves the road sample with shaft speed and retains the electromechanical orders', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const audio = mount(useCarSound)()
    unlock()
    await ready()
    const state = { elapsed: 1, speed: 42, torque: 310, frequency: 800, rpm: 12000, cooling: .3,
      wheelAngle: 1, friction: 0, frictionKW: 0, chargeKW: 0, regenKW: 0, charging: false }
    audio.update(state as Parameters<typeof audio.update>[0])
    expect(ctx.sources.filter(n => n.loop).length).toBeGreaterThan(0)
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources.filter(n => n.loop)).toHaveLength(2)
    expect(ctx.levels().at(-1)).toBeCloseTo(1.04, 1)
    expect(ctx.filters.map(n => n.frequency.value)).toEqual(expect.arrayContaining([200, 800, 1600]))
    audio.hit('plug')
    audio.silence()
    expect(ctx.sources.slice(1).every(n => n.stopped)).toBe(true)
  })

  it('waits for a different route instead of repeating flybys in a loop', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const update = mount(() => useFlightSound(false))()
    unlock()
    await ready()
    const here = { page: { id: 'options' }, origin: { code: 'ENH' }, end: { code: 'WUH' } } as Parameters<typeof update>[1]
    for (let i = 0; i < 80; i++) update(i / 2, here)
    expect(ctx.sources).toHaveLength(0)
    expect(ctx.tones).toHaveLength(0)
    update(40, { ...here, origin: here.end })
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].loop).toBe(false)
  })

  it('runs neither a whine nor an LFO under a constant crowd or freezer', async () => {
    const ready = samplesReady()
    const market = new MarketSound()
    market.unlock()
    await ready()
    market.mix(1, .6)
    const levels = ctx.levels()
    ctx.currentTime += 5
    market.mix(1, .6)
    expect(ctx.levels()).toEqual(levels)
    expect(ctx.sources.filter(n => n.loop)).toHaveLength(1)
    expect(ctx.tones).toHaveLength(0)
    market.play('pick', .22)
    market.play('place', .4)
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    market.play('tick')
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(2)
    market.close()
  })

  it('uses the trimmed river loop and makes no scheduled whistles at night', async () => {
    const ready = samplesReady()
    const town = new Ambience()
    town.wake()
    await ready()
    ctx.currentTime = .1
    town.frame({
      foot: true, lab: 'off', camera: { position: { x: 0, y: 2, z: 0 }, matrixWorld: { elements: [1, 0, 0] } },
      look: { uNight: { value: 1 } },
    } as unknown as Parameters<Ambience['frame']>[0])
    const source = ctx.sources.find(n => n.loop)!
    expect(source).toMatchObject({ loopStart: .075, stopped: false })
    expect(ctx.tones).toHaveLength(0)
    town.mute(true)
    expect(ctx.levels()[0]).toBe(0)
    expect(source.stopped).toBe(true)
    town.close()
  })

  it('only sonifies visible gas loss and zeros the output on pause', () => {
    const s = new TideSound()
    s.wake()
    const n = { phase: 'hold' as const, away: 100, curve: 0, mass: 1, over: 0 }
    s.update(n, 1, false)
    expect(ctx.levels()[0]).toBe(0)
    ctx.currentTime += 1
    s.update({ ...n, phase: 'tear' }, 1, false)
    expect(ctx.levels()[0]).toBeGreaterThan(0)
    s.update(n, 1, true)
    expect(ctx.levels()[0]).toBe(0)
    expect(ctx.tones).toHaveLength(0)
    s.close()
  })

  it('keeps the original voyager score gain and releases the entry note', () => {
    const unlock = gesture()
    const ref = mount(useSolarAudio)()
    unlock()
    expect(ref.current).toBeTruthy()
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += .1
      ref.current!.update({ scene: { mode: 'family' }, progress: 0, speed: 0, nearest: null, moving: false })
    }
    expect(ctx.tones).toHaveLength(1)
    expect(ctx.tones[0].stopped).toBe(true)
    expect(ctx.sources).toHaveLength(0)
    expect(ctx.levels()[1]).toBeCloseTo(.34)
  })
})

describe('impact levels and mute', () => {
  it('does not put a DC component from asymmetric chest distortion on the output', () => {
    chest(new Probe() as unknown as AudioContext)
    const last = ctx.filters.at(-1)!
    expect(last.type).toBe('highpass')
    expect(last.frequency.value).toBeGreaterThanOrEqual(15)
    expect(last.frequency.value).toBeLessThan(25)
    expect(ctx.levels().at(-1)).toBeLessThan(.2)
  })

  it('rejects the offset from dense electrode impulses and silences them immediately', () => {
    const ear = new Ear({ tune: new Float32Array(192 * 3), rate: new Float32Array(192) } as ConstructorParameters<typeof Ear>[0])
    ear.start()
    ear.pop(.95)
    const samples = ctx.sources[0].buffer!.getChannelData(0)
    expect(Math.abs(samples[0]) + Math.abs(samples.at(-1)!)).toBe(0)
    expect(ctx.filters.at(-1)!.type).toBe('highpass')
    expect(ctx.levels()[0]).toBeLessThan(.35)
    ear.setOn(false)
    expect(ctx.levels()[0]).toBe(0)
    ear.pop(.95)
    expect(ctx.sources).toHaveLength(1)
    ear.dispose()
  })

  it('gives the latch, door and bolt headroom for overlapping contacts', async () => {
    const ready = samplesReady()
    const sound = new Lock()
    sound.muted = false
    sound.wake()
    await ready()
    for (const kind of ['latch', 'stop', 'wood'] as const) {
      ctx.currentTime += .25
      sound.hit(kind)
      const samples = ctx.sources.at(-1)!.buffer!.getChannelData(0)
      const level = ctx.levels().at(-1)! * Math.max(...samples.map(Math.abs))
      expect(level).toBeLessThan(.5)
      expect(level).toBeGreaterThan(.15)
    }
    sound.close()
  })

  it('waits for the first gesture, stops the specimen and never replays a missed paper cue', async () => {
    const ready = samplesReady(), unlock = gesture(window)
    const card = new CardSound()
    const release = card.listen()
    card.lift()
    expect(fetch).not.toHaveBeenCalled()
    unlock()
    await ready()
    expect(ctx.sources).toHaveLength(0)
    card.switchPower(false)
    expect(ctx.levels()[0]).toBeGreaterThan(.85)
    card.settle()
    expect(ctx.sources[0].stopped).toBe(true)
    release()
    const paper = new PaperSound()
    unlock()
    paper.play('snip')
    await ready()
    expect(ctx.sources).toHaveLength(0)
    paper.play('take')
    expect(ctx.levels()[0]).toBeGreaterThan(.85)
    paper.dispose()
    expect(ctx.sources.every(n => n.stopped)).toBe(true)
  })

  it('allows a rising blade passage pitch without a strong continuous high line', () => {
    const s = engineAudio(new Probe() as unknown as AudioContext)
    s.update(1)
    expect(ctx.levels()[0]).toBeCloseTo(.313)
    expect(ctx.levels()[0]).toBeGreaterThan(0)
    for (const n of ctx.sources) {
      const samples = n.buffer!.getChannelData(0)
      expect(Math.abs(samples[0] - samples.at(-1)!)).toBe(0)
    }
    s.stop()
    expect(ctx.levels()[0]).toBe(0)
    expect([...ctx.sources, ...ctx.tones].every(n => n.stopped)).toBe(true)
  })

  it('keeps grinding audible between strikes and stops it when the performance is stopped', () => {
    const bells = new BronzeVoice()
    bells.rub(1)
    const gain = ctx.gains.at(-1)!.gain
    expect(Math.max(...gain.scheduled)).toBeCloseTo(.25)
    bells.stop()
    expect(ctx.levels()[0]).toBe(0)
    expect(ctx.sources[0].stopped).toBe(true)
    bells.dispose()
  })

  it('discards a slow impact download across pause and resume, even on a frozen clock', async () => {
    const ready = samplesReady()
    const s = new LastDay()
    const frame: Hearing = { mode: 'fall', value: 0, playing: true, clear: false, place: 'gulf', layer: 'rock', opening: false, u: .4 }
    s.wake()
    s.update(frame)
    s.update({ ...frame, playing: false })
    expect(ctx.sources).toHaveLength(0)
    s.update(frame)
    await ready()
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].loop).toBe(true)
    s.update({ ...frame, value: -.01, u: .39 })
    s.update(frame)
    expect(ctx.sources.filter(source => !source.loop)).toHaveLength(1)
    s.update({ ...frame, value: -15, u: .1 })
    expect(ctx.sources.every(source => source.stopped)).toBe(true)
    s.close()
  })

  it('disconnects the Fourier oscillator immediately on each local stop and on leaving', () => {
    const voice = new Voice('flute', 4)
    expect(voice.toggle()).toBe(true)
    expect(voice.toggle()).toBe(false)
    expect(ctx.levels()[0]).toBe(0)
    expect(ctx.tones[0].disconnected).toBe(true)
    voice.toggle()
    voice.close()
    expect(ctx.tones.every(n => n.stopped)).toBe(true)
    expect(ctx.state).toBe('closed')
  })

  it('mutes both the pluck and room tail while the instrument clock continues', () => {
    const player = new UkulelePlayer()
    player.ensureContext()
    const master = ctx.gains.find(n => n.gain.value === .9)!
    player.setMuted(true)
    player.strike(0, 0, 1)
    expect(master.gain.value).toBe(0)
    expect(ctx.state).toBe('running')
    expect(ctx.sources).toHaveLength(0)
    player.setMuted(false)
    expect(master.gain.value).toBe(.9)
    player.dispose()
  })

  it('releases independent freeze controls only after the last one resumes', async () => {
    const host = { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, AudioContext: Probe as unknown as typeof AudioContext }
    installWorldPlaybackGuards(host)
    const bed = new host.AudioContext()
    let scene = false, specimen = false
    const render = mount(() => { usePausedAudio(scene); usePausedAudio(specimen) })
    scene = true
    render()
    await quiet()
    expect(bed.state).toBe('suspended')
    specimen = true
    render()
    scene = false
    render()
    await quiet()
    expect(bed.state).toBe('suspended')
    specimen = false
    render()
    expect(bed.state).toBe('running')
    await bed.close()
  })

  it('holds the output on the visible transport button and releases it on unmount', async () => {
    const host = { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, AudioContext: Probe as unknown as typeof AudioContext }
    installWorldPlaybackGuards(host)
    const context = new host.AudioContext()
    const box = document.createElement('div')
    const root = createRoot(box)
    let playing = true
    function render() {
      root.render(createElement(Transport, {
        label: 'Travel', value: .4, onChange() {}, playing, playLabel: playing ? 'Pause' : 'Play',
        onPlay() { playing = !playing; render() },
      }))
    }
    act(render)
    const toggle = () => act(() => box.querySelector('button')!.click())
    toggle()
    expect(playing).toBe(false)
    await quiet()
    expect(context.state).toBe('suspended')
    toggle()
    expect(playing).toBe(true)
    expect(context.state).toBe('running')
    toggle()
    await quiet()
    expect(context.state).toBe('suspended')
    act(() => root.unmount())
    expect(context.state).toBe('running')
    await context.close()
  })

  it('distinguishes an explicit pause from an idle slider and releases it on scene change', async () => {
    const host = { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, AudioContext: Probe as unknown as typeof AudioContext }
    installWorldPlaybackGuards(host)
    const instrument = new host.AudioContext()
    let playing = false, scene = 'one'
    const render = mount(() => useAudioTransport(playing, scene))
    expect(instrument.state).toBe('running')
    playing = true
    render()()
    playing = false
    render()
    await quiet()
    expect(instrument.state).toBe('suspended')
    expect(isWorldPaused()).toBe(false)
    scene = 'two'
    render()
    expect(instrument.state).toBe('running')
    await instrument.close()
  })
})

describe('scene recordings and hand-driven sounds', () => {
  it('never replays a bee signal or a late takeoff when returning from mute', async () => {
    const ready = samplesReady(), unlock = gesture(window, 'pointerdown')
    const swarm = new Swarm()
    dispose.push(() => swarm.dispose())
    const field: SoundFrame = { shot: 'cluster', time: 0, speed: 0, turn: 0, sweep: 0, pulse: 0, wing: 0,
      walk: 0, warmth: 0, atSwarm: 1, distance: 2.4 }
    swarm.update(field)
    expect(fetch).not.toHaveBeenCalled()
    unlock()
    await ready()
    const quorum = { ...field, shot: 'quorum' as const, warmth: .45 }
    swarm.update(quorum)
    swarm.update({ ...quorum, time: .2 })
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    setWorldAudioMuted(true)
    expect(ctx.sources.every(n => n.stopped && n.disconnected)).toBe(true)
    swarm.update({ ...field, shot: 'flight', time: 1 })
    setWorldAudioMuted(false)
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    expect(ctx.sources.some(n => n.loop && !n.stopped)).toBe(true)
  })

  it('skips cold gravel and stops the cutter and the train on a local pause', async () => {
    const ready = samplesReady(), unlock = gesture(window, 'pointerdown')
    const sound = new Foley()
    dispose.push(() => sound.dispose())
    const scene = new Journey(arrival({ step: 'through' }), false)
    unlock()
    sound.play('gravel')
    await ready()
    expect(ctx.sources).toHaveLength(0)
    sound.play('gravel')
    expect(ctx.sources[0].offset).toBeGreaterThan(.04)
    scene.playing = true
    scene.time = 7.2
    sound.mix(scene, 0)
    expect(ctx.sources.at(-1)!.offset).toBeCloseTo(.78)
    scene.playing = false
    sound.mix(scene, 0)
    expect(ctx.sources.every(n => n.stopped && n.disconnected)).toBe(true)
    scene.playing = true
    scene.time = 8
    sound.mix(scene, 0)
    expect(ctx.sources.at(-1)!.offset).toBeCloseTo(1.58)
  })

  it('stops a melting ball and never releases a stale impact on reopening the gate', async () => {
    const ready = samplesReady(), unlock = gesture(window, 'pointerdown')
    const air = ambience()
    dispose.push(() => air.dispose())
    air.mix(.4, 0)
    expect(fetch).not.toHaveBeenCalled()
    unlock()
    air.hit('brick')
    await ready()
    expect(ctx.sources.every(n => n.loop && n.offset > 0)).toBe(true)
    air.hit('thaw')
    const hit = ctx.sources.at(-1)!
    expect(hit.loop).toBe(false)
    expect(hit.offset).toBeGreaterThan(.1)
    const release = holdWorldAudio()
    expect(hit.stopped && hit.disconnected).toBe(true)
    air.hit('snow')
    release()
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
  })

  it('separates the rain from the sliding paper and never queues a cold snip', async () => {
    const ready = samplesReady(), unlock = gesture(window, 'pointerdown')
    const paper = paperSounds()
    dispose.push(() => paper.dispose())
    unlock()
    paper.hit('snip')
    await ready()
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].loop).toBe(true)
    paper.brush(1)
    expect(ctx.sources.filter(n => n.loop)).toHaveLength(2)
    ctx.currentTime += .1
    paper.hit('through')
    paper.hit('through')
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    const resume = holdWorldAudio()
    expect(ctx.sources.every(n => n.stopped && n.disconnected)).toBe(true)
    resume()
    expect(ctx.sources.filter(n => !n.stopped)).toHaveLength(1)
    expect(ctx.sources.at(-1)!.loop).toBe(true)
  })

  it('leaves the wing ratio intact and never plays an old swipe on decode or resume', async () => {
    const ready = samplesReady()
    const buzz = new Buzz()
    dispose.push(() => buzz.dispose())
    expect(fetch).not.toHaveBeenCalled()
    buzz.enable()
    buzz.swat(.2, false)
    await ready()
    expect(ctx.sources).toHaveLength(1)
    buzz.hover(FIRST_HZ / CRUISE_HZ)
    const drone = ctx.sources.at(-1)!
    expect(drone.playbackRate.value).toBeCloseTo(277 / 218, 6)
    expect(drone.offset).toBe(0)
    buzz.hover(1 / 300)
    expect(drone.playbackRate.value).toBeCloseTo(1 / 300, 7)
    buzz.wind(.34)
    expect(ctx.sources.at(-1)!.offset).toBeGreaterThan(.09)
    setWorldAudioMuted(true)
    const before = worldContacts()
    buzz.swat(.2, false)
    expect(worldContacts().contacts).toBe(before.contacts + 1)
    expect(ctx.sources.every(v => v.stopped)).toBe(true)
    setWorldAudioMuted(false)
    expect(ctx.sources.filter(v => !v.loop)).toHaveLength(1)
  })

  it('does not sustain the zoom tone and keeps lap pitch, even across a pause', () => {
    const coast = new CoastSound()
    dispose.push(() => coast.dispose())
    coast.wake()
    coast.dive(true)
    coast.dive(true)
    expect(ctx.tones).toHaveLength(1)
    expect(ctx.tones[0].frequency.value).toBe(78)
    expect(ctx.tones[0].stopAt).toBeLessThan(ctx.currentTime + .5)
    coast.tap(4)
    expect(ctx.tones[1].frequency.value).toBe(876 + 47 * 4)
    const release = holdWorldAudio()
    expect(ctx.tones.every(n => n.disconnected)).toBe(true)
    coast.sprinkle()
    release()
    expect(ctx.tones).toHaveLength(4)
    coast.tap(10)
    expect(ctx.tones[4].frequency.value).toBe(876 + 47 * 9)
  })

  it('does not vibrate for the opening spin, but still responds to a muted finger', () => {
    const postMessage = vi.fn()
    vi.stubGlobal('ShapeOfWorldApp', { postMessage })
    const fan = new Rattle()
    dispose.push(() => fan.dispose())
    setWorldAudioMuted(true)
    fan.step(0, .7, .5)
    expect(postMessage).not.toHaveBeenCalled()
    const before = worldContacts()
    fan.unlock()
    expect(worldContacts().contacts).toBe(before.contacts)
    fan.unlock(true)
    expect(worldContacts().contacts).toBe(before.contacts + 1)
    fan.step(0, 0, .5)
    fan.step(0, .7, .5)
    expect(postMessage).toHaveBeenCalledOnce()
    expect(JSON.parse(postMessage.mock.calls[0][0]).payload).toEqual({ kind: 'tick', strength: .4 })
    expect(fan.started).toBe(false)
  })

  it('does not ignite a second time when the running fan is unmuted', async () => {
    const ready = samplesReady(), fan = new Rattle()
    dispose.push(() => fan.dispose())
    fan.unlock()
    await ready()
    fan.run(.5)
    expect(ctx.sources.filter(s => !s.loop)).toHaveLength(1)
    setWorldAudioMuted(true)
    expect(ctx.sources.every(n => n.stopped)).toBe(true)
    setWorldAudioMuted(false)
    fan.run(.5)
    expect(ctx.sources.filter(s => !s.loop)).toHaveLength(1)
    fan.run(.4)
    fan.run(.35)
    expect(ctx.sources.filter(s => !s.loop)).toHaveLength(2)
  })
})
