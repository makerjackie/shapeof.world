import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SITE_BGM_VOLUME } from '~/lib/site-bgm'
import { resetWorldPlaybackForTests, isWorldPaused, installWorldPlaybackGuards } from '~/lib/world-playback'
import { Transport, useAudioTransport, usePausedAudio } from './world-kit'
import { Sound as LastDay, type Hearing } from './worlds/last-day/sound'
import { BronzeVoice } from './worlds/bianzhong/sound'
import { createAirportSound } from './worlds/airport/sound'
import { buildSound } from './worlds/black-hole-flyby/black-hole-flyby-audio'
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
import { TideSound } from './worlds/tidal-disruption/sound'
import { engineAudio } from './worlds/turbofan-engine/rattle'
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
import { sound as rocket } from './worlds/rocket-landing/sound'
import { setScoreGain } from './worlds/starry-night/village/score'
import { Sound as Scale } from './worlds/scale-of-everything/sound'
import { Air } from './worlds/snowflake/sound'
import { Sound as Volcano } from './worlds/volcano/sound'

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
  start() { this.started = true }
  stop() { this.stopped = true }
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
  createDynamicsCompressor() { return new Node() }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
    return { numberOfChannels, length, sampleRate, duration: length / sampleRate, getChannelData: (i: number) => data[i] }
  }
  levels() { return this.gains.map(n => n.gain.value) }
}

const dispose: (() => void)[] = []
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

/** jsdom events are untrusted. Exercise the exact installed gesture handler. */
function gesture(target: Window | Document = document) {
  const spy = vi.spyOn(target, 'addEventListener')
  return () => {
    const listeners = spy.mock.calls.filter(([type]) => type === 'pointerup')
    expect(listeners.length).toBeGreaterThan(0)
    const listener = listeners.at(-1)![1] as EventListener
    listener({ isTrusted: true } as Event)
    expect(ctx.state).toBe('running')
  }
}

describe('continuous sound vs one-shot feedback', () => {
  it('keeps the default backing track below the small interaction sounds', () => {
    expect(SITE_BGM_VOLUME).toBeGreaterThan(0)
    expect(20 * Math.log10(SITE_BGM_VOLUME)).toBeLessThan(-43)
  })

  it('does not play the stomach cycle, a pulse or breathing on a timer', () => {
    const foley = makeFoley()
    foley.enable(true)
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

  it('limits shore air to the coast, without the aurora chord', () => {
    const s = new ShoreSound()
    s.start()
    s.update({ height: 0, sea: true, glow: 1 })
    expect(s.report.wind).toBeGreaterThan(0)
    s.update({ height: 99, sea: true, glow: 1 })
    expect(s.report.wind).toBe(0)
    expect(ctx.tones).toHaveLength(0)
    s.setOn(false)
    expect(ctx.levels()[0]).toBe(0)
    s.dispose()
    expect(ctx.state).toBe('closed')
  })

  it('does not carry the surf into space or play a chord during totality', () => {
    const s = new ShadowSound()
    s.start()
    s.update({ where: 'ground', sea: true, light: 0, deep: 1 })
    expect(s.report.wind).toBeGreaterThan(0)
    s.update({ where: 'moon', sea: false, light: 0, deep: 1 })
    expect(s.report.wind).toBe(0)
    expect(ctx.tones).toHaveLength(0)
    s.bell(true)
    expect(ctx.tones.every(t => t.stopped)).toBe(true)
  })

  it('holds a fixed wind at fixed speed even in a stall', () => {
    const s = new Flight()
    s.start()
    const levels = Array.from({ length: 80 }, (_, i) => {
      ctx.currentTime = i / 2
      s.update({ wind: .4, torn: 1, engine: 0, turning: 0 })
      return s.report.wind
    })
    expect(new Set(levels).size).toBe(1)
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources).toHaveLength(1)
  })

  it('only plays air while snow is falling', () => {
    const s = new Air()
    s.start()
    s.update(1)
    expect(s.report.wind).toBeGreaterThan(0)
    s.update(.55)
    expect(s.report.wind).toBe(0)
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
    expect(master.setTargetAtTime.mock.calls[0][0]).toBeCloseTo(.022)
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

  it('makes only one short contact on a battery step, even in winter', () => {
    const s = new Cell()
    s.start()
    for (const step of ['winter', 'winter', 'module']) {
      s.update({ step, temp: -20 } as Parameters<Cell['update']>[0], 0)
    }
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].stopped).toBe(true)
    expect(ctx.tones).toHaveLength(0)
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
    expect(attack).toBeLessThan(.2)
    expect(ctx.tones.length).toBeGreaterThan(0)
    expect(ctx.tones.every(t => t.stopped)).toBe(true)
  })

  it('creates no oscillators to pump the sea or rocket noise', () => {
    const r = rocket()
    expect(ctx.sources.some(n => n.loop)).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    r.dispose()
  })

  it('silences the held rocket flight without muting the sea after landing', () => {
    const r = rocket()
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

  it('keeps the strongest earthquake rumble below the fracture', () => {
    const s = new Ground()
    s.start()
    s.level(1)
    expect(ctx.levels()[1]).toBeLessThan(.015)
    s.crack(7.6)
    expect(ctx.tones).toHaveLength(1)
    expect(ctx.tones[0].stopped).toBe(true)
  })

  it('bounds the weather bed at full rain and wind', () => {
    const s = new WeatherSound()
    s.start()
    s.update(1, 1, false)
    expect(Math.max(...ctx.levels())).toBeLessThan(.016)
    s.stop()
  })

  it('keeps a sealed volcano steady without triggering imaginary bubbles', () => {
    const s = new Volcano()
    s.start()
    const levels = Array.from({ length: 120 }, (_, i) => {
      ctx.currentTime = i / 3
      s.update({ rumble: .3, bubbles: .9, hiss: .1 })
      return ctx.levels().slice(1).join()
    })
    expect(new Set(levels).size).toBe(1)
    expect(ctx.tones).toHaveLength(0)
  })
})

describe('sound sources follow the picture', () => {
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

  it('keeps the black hole silent outside the ship even at maximum lensing', () => {
    const c = new Probe() as unknown as AudioContext
    const s = buildSound(c, c.destination)
    const orbit = { away: 3, speed: .7, rush: 1, lens: 1, engine: 0, inside: 0 }
    s.hear(orbit)
    expect(ctx.levels().every(v => !v)).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    s.hear({ ...orbit, inside: 1 })
    expect(ctx.levels()[0]).toBeGreaterThan(0)
    expect(ctx.sources.filter(n => !n.loop)).toHaveLength(1)
    s.stop()
  })

  it('does not play a pump tone, glug or passing car in a stationary tap view', () => {
    const unlock = gesture()
    const audio = new CitySound()
    dispose.push(audio.listen())
    unlock()
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += .1
      audio.update({ scene: 'tap', distance: 55, waterFlow: .8, pump: 1, action: 1 })
    }
    expect(ctx.sources.length).toBeGreaterThan(0)
    expect(ctx.sources.every(s => s.loop)).toBe(true)
    expect(ctx.tones).toHaveLength(0)
    audio.muteUntilNextFrame()
    expect(ctx.state).toBe('suspended')
  })

  it('tracks the train across the platform without pumping up the rail level in each pass', () => {
    const unlock = gesture()
    const audio = new CitySound()
    dispose.push(audio.listen())
    unlock()
    function move(scene: string) {
      const power = []
      for (let i = -60; i <= 60; i++) {
        ctx.currentTime += .125
        audio.update({ scene, train: i, distance: 55 })
        power.push(ctx.levels().slice(1).reduce((sum, v) => sum + v * v, 0))
      }
      return power
    }
    const platform = move('metro')
    expect(Math.min(...platform)).toBeGreaterThan(0)
    expect(Math.max(...platform)).toBeLessThan(1.3 * Math.min(...platform))
    const street = move('street')
    expect(Math.max(...street)).toEqual(Math.min(...street))
  })

  it('leaves the garden quiet at night, with no insects or idling pumps', () => {
    const unlock = gesture()
    const audio = new CompoundSound()
    dispose.push(audio.listen())
    unlock()
    const frame = { step: 'night' as const, hour: 21, car: 0, inside: false, rain: 0, ride: 0, pump: 0, power: 1, foot: -1, paused: false }
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += .1
      audio.update(frame)
    }
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources.every(n => n.loop)).toBe(true)
    expect(ctx.levels().slice(1).every(v => !v)).toBe(true)
    audio.update({ ...frame, step: 'water', pump: 1 })
    expect(Math.max(...ctx.levels().slice(1))).toBeCloseTo(.01)
  })

  it('uses filtered motion noise instead of steady electric motor notes', () => {
    const unlock = gesture(window)
    const audio = mount(useCarSound)()
    unlock()
    const state = { elapsed: 1, speed: 42, torque: 310, frequency: 800, rpm: 12000, cooling: .3,
      wheelAngle: 1, friction: 0, frictionKW: 0, chargeKW: 0, regenKW: 0, charging: false }
    audio.update(state as Parameters<typeof audio.update>[0])
    expect(ctx.sources.filter(n => n.loop).length).toBeGreaterThan(0)
    expect(ctx.tones).toHaveLength(0)
    expect(Math.max(...ctx.levels().slice(1))).toBeLessThan(.03)
  })

  it('waits for a different route instead of repeating flybys in a loop', () => {
    const unlock = gesture()
    const update = mount(() => useFlightSound(false))()
    unlock()
    const here = { page: { id: 'options' }, origin: { code: 'ENH' }, end: { code: 'WUH' } } as Parameters<typeof update>[1]
    for (let i = 0; i < 80; i++) update(i / 2, here)
    expect(ctx.sources).toHaveLength(0)
    expect(ctx.tones).toHaveLength(0)
    update(40, { ...here, origin: here.end })
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].loop).toBe(false)
  })

  it('runs neither a whine nor an LFO under a constant crowd or freezer', () => {
    const market = new MarketSound()
    market.unlock()
    market.mix(1, .6)
    const levels = ctx.levels()
    ctx.currentTime += 5
    market.mix(1, .6)
    expect(ctx.levels()).toEqual(levels)
    expect(ctx.sources.filter(n => n.loop).length).toBeGreaterThan(0)
    expect(ctx.tones).toHaveLength(0)
    market.close()
  })

  it('uses a continuous river seam and makes no scheduled whistles at night', () => {
    const town = new Ambience()
    town.wake()
    const source = ctx.sources.find(n => n.loop)!
    const water = source.buffer!.getChannelData(0)
    expect(Math.abs(water[0])).toBe(0)
    expect(Math.abs(water.at(-1)!)).toBe(0)
    expect(ctx.tones).toHaveLength(0)
    town.mute(true)
    expect(ctx.levels()[0]).toBe(0)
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

  it('leaves only a bounded entry note between planets and puts the score behind it', () => {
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
    expect(ctx.levels()[1]).toBeLessThan(.03)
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

  it('gives the latch, door and bolt headroom for overlapping contacts', () => {
    const sound = new Lock()
    sound.muted = false
    sound.wake()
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

  it('keeps the relay switch and the quietest paper action above the shared bed', async () => {
    const card = new CardSound()
    card.switchPower(false)
    await Promise.resolve()
    expect(Math.max(...ctx.gains[0].gain.scheduled)).toBeGreaterThan(.05)
    card.dispose()
    const paper = new PaperSound()
    paper.play('take')
    expect(Math.max(...ctx.gains[0].gain.scheduled)).toBeGreaterThan(.28)
    expect(ctx.sources.every(n => n.stopped)).toBe(true)
    paper.dispose()
  })

  it('allows a rising blade passage pitch without a strong continuous high line', () => {
    const s = engineAudio(new Probe() as unknown as AudioContext)
    s.update(1)
    expect(ctx.levels()[0]).toBeLessThan(.2)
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
    expect(Math.max(...gain.scheduled)).toBeGreaterThan(.6)
    bells.stop()
    expect(ctx.levels()[0]).toBe(0)
    expect(ctx.sources[0].stopped).toBe(true)
    bells.dispose()
  })

  it('discards a slow impact download across pause and resume, even on a frozen clock', async () => {
    const s = new LastDay()
    const frame: Hearing = { mode: 'fall', value: 0, playing: true, clear: false, place: 'gulf', layer: 'rock', opening: false, u: .4 }
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
    s.wake()
    s.update(frame)
    s.update({ ...frame, playing: false })
    expect(ctx.levels()[0]).toBe(0)
    s.update(frame)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(ctx.tones).toHaveLength(0)
    expect(ctx.sources.every(source => source.loop)).toBe(true)
    s.update({ ...frame, value: -.01, u: .39 })
    s.update(frame)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(ctx.tones).toHaveLength(1)
    expect(ctx.sources.filter(source => !source.loop)).toHaveLength(1)
    expect(Math.max(...ctx.gains.at(-1)!.gain.scheduled)).toBeLessThan(.22)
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
    const master = ctx.gains.find(n => n.gain.value === .29)!
    player.setMuted(true)
    player.strike(0, 0, 1)
    expect(master.gain.value).toBe(0)
    expect(ctx.state).toBe('running')
    expect(ctx.sources).toHaveLength(0)
    player.setMuted(false)
    expect(master.gain.value).toBe(.29)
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
    expect(bed.state).toBe('suspended')
    specimen = true
    render()
    scene = false
    render()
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
    expect(context.state).toBe('suspended')
    toggle()
    expect(playing).toBe(true)
    expect(context.state).toBe('running')
    toggle()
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
    expect(instrument.state).toBe('suspended')
    expect(isWorldPaused()).toBe(false)
    await Promise.resolve()
    scene = 'two'
    render()
    expect(instrument.state).toBe('running')
    await instrument.close()
  })
})
