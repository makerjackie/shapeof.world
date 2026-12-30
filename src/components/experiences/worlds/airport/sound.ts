import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { noiseBuffer } from '~/lib/ambient-audio'

export type AirportSoundState = {
  zone: 'approach' | 'taxi' | 'gate' | 'terminal' | 'belt' | 'cabin' | 'takeoff'
  power: number
  motion: number
  proximity: number
}
export type AirportCue = 'touch' | 'scan' | 'dock' | 'ready' | 'delay' | 'click'

function level(x: number) {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0
}

function makeMixer(ctx: AudioContext) {
  const bank = new SoundBank(recordings, {}, 3)
  bank.open(ctx)
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -14
  limiter.knee.value = 9
  limiter.ratio.value = 3
  limiter.attack.value = 0.005
  limiter.release.value = 0.21
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(limiter).connect(ctx.destination)
  const bed = ctx.createGain()
  bed.gain.value = 0
  bed.connect(master)

  const noise = noiseBuffer(ctx, 1733)

  function filter(type: BiquadFilterType, frequency: number, q: number) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    return node
  }

  function layer(source: AudioNode, frequency: AudioParam) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(bed)
    return (volume: number, hz: number, response = 0.11) => {
      const now = ctx.currentTime
      gain.gain.setTargetAtTime(volume, now, response)
      frequency.setTargetAtTime(hz, now, response)
    }
  }

  function wind(offset: number, type: BiquadFilterType, q: number) {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const band = filter(type, 300, q)
    src.connect(band)
    src.start(0, offset)
    return layer(band, band.frequency)
  }

  const rumble = wind(0, 'lowpass', -1)
  const exhaust = wind(1.32, 'bandpass', 0.79)
  const air = wind(2.2, 'bandpass', 0.88)
  // A brief return off the floor and walls. No feedback, so a paused room has no tail.
  const early = ctx.createDelay(0.15)
  early.delayTime.value = 0.077
  const bounce = ctx.createGain()
  bounce.gain.value = 0
  bed.connect(early).connect(bounce).connect(master)

  let lastTick = -1
  let previousZone: AirportSoundState['zone'] | null = null
  let previousMotion = 0
  const cueTimes = new Map<AirportCue, number>()
  function cue(name: AirportCue) {
    const t = ctx.currentTime
    if (t - (cueTimes.get(name) ?? -10) < (name === 'click' ? .065 : .18)) return
    cueTimes.set(name, t)
    if (name === 'touch') bank.play('dock', .87, .76)
    else if (name === 'scan') bank.play('scan', .92)
    else if (name === 'dock') bank.play('bag')
    else if (name === 'ready') bank.play('dock')
    else bank.play('switch', .86, name === 'delay' ? .85 : 1)
  }

  function mix(state: AirportSoundState, force = false) {
    const t = ctx.currentTime
    const { zone } = state
    const speed = level(state.motion)
    const changed = previousZone !== zone || previousMotion !== speed
    if (!force && !changed && t - lastTick < 0.04) return
    lastTick = t
    if (changed || force) {
      previousZone = zone
      previousMotion = speed
    }
    if (!speed) {
      bank.stop()
      bed.gain.cancelScheduledValues(t)
      bed.gain.setValueAtTime(0, t)
      return
    }

    const p = level(state.power)
    const near = level(state.proximity)
    const gate = zone === 'gate'
    const terminal = zone === 'terminal'
    const belt = zone === 'belt'
    const cabin = zone === 'cabin'
    const taxi = zone === 'taxi'
    const indoor = terminal || belt || cabin
    const ramp = gate || taxi
    const airframe = terminal || belt ? 0.025 : cabin ? 0.48 : 1
    const dist = 0.19 + 0.81 * near
    const jet = airframe * dist * (0.08 + p * 0.92)
    // The louder the jet at the camera, the less headroom the ambience
    // may take. Keep the warning and tyre transients on the separate cue bus.
    bed.gain.setTargetAtTime(Math.sqrt(speed) * (indoor ? .54 : .43 - .12 * jet), t, .08)
    const windSpeed = indoor ? 0 : ramp ? .09 : .19 + .41 * p
    rumble(.18 + .88 * jet, 118 + p * 261 * (cabin ? .38 : 1), .24)
    exhaust(jet * (cabin ? .1 : .35), 303 + 1087 * p * dist, .21)
    air(.08 + windSpeed * .32, cabin ? 388 : indoor ? 648 : 520 + 870 * windSpeed)
    // Inside the terminal the crowd and luggage are a single concourse.
    // Engine speed and proximity still drive the external and cabin sound.
    bank.bed('lounge', terminal ? .94 : belt ? .81 : gate ? .42 : 0, 1, gate ? 1600 : 13000)
    bounce.gain.setTargetAtTime(terminal ? .31 : belt ? .22 : .04, t, .16)
  }

  function fade(up: boolean) {
    if (!up) bank.stop()
    master.gain.cancelScheduledValues(ctx.currentTime)
    if (up) master.gain.setTargetAtTime(.86, ctx.currentTime, .06)
    else master.gain.setValueAtTime(0, ctx.currentTime)
  }
  return { mix, cue, fade, dispose: () => bank.close() }
}

export function createAirportSound() {
  let ctx: AudioContext | undefined
  let mixer: ReturnType<typeof makeMixer> | undefined
  let active = false
  let disposed = false
  let state: AirportSoundState = { zone: 'approach', power: 0.45, motion: 1, proximity: 0.6 }

  function visibility() {
    if (!ctx || !active) return
    if (document.hidden) {
      mixer?.fade(false)
      void ctx.suspend().catch(() => {})
    } else {
      void enable()
    }
  }

  // Call synchronously from the speaker button or another explicit gesture.
  async function enable(): Promise<boolean> {
    if (disposed || typeof window === 'undefined' || document.hidden) return false
    if (active && mixer && ctx?.state === 'running') return true
    active = true
    try {
      if (!ctx) {
        const Ctor = window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return false
        ctx = new Ctor({ latencyHint: 'interactive' })
        document.addEventListener('visibilitychange', visibility)
      }
      // iOS must receive the resume request inside the original user gesture.
      const current = ctx
      await current.resume()
      mixer ??= ctx === current ? makeMixer(current) : undefined
      if (!active || !mixer || ctx !== current || document.hidden || current.state !== 'running') return false
      mixer.mix(state, true)
      mixer.fade(true)
      return true
    } catch {
      return false
    }
  }

  function mute() {
    active = false
    mixer?.fade(false)
    void ctx?.suspend().catch(() => {})
  }
  function update(next: AirportSoundState) {
    state = next
    if (active && ctx?.state === 'running' && !document.hidden) mixer?.mix(next)
  }
  function cue(name: AirportCue) {
    if (name !== 'delay' && name !== 'ready') haptic(name === 'touch' ? 'thud' : name === 'dock' ? 'tap' : 'tick')
    if (active && ctx?.state === 'running' && !document.hidden) mixer?.cue(name)
  }
  function dispose() {
    disposed = true
    mixer?.dispose()
    active = false
    if (ctx) {
      document.removeEventListener('visibilitychange', visibility)
      void ctx.close().catch(() => {})
    }
    ctx = undefined
    mixer = undefined
  }
  return { enable, mute, update, cue, dispose }
}
