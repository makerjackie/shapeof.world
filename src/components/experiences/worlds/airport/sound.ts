import { noiseBuffer } from '~/lib/ambient-audio'
/** Original procedural effects. One user gesture starts the mixer, no downloaded audio. */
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
  const chatter = wind(2.93, 'bandpass', 2.2)
  const vowels = wind(0.51, 'bandpass', 3.8)
  const wheels = wind(3.82, 'bandpass', 1.4)
  // A brief return off the floor and walls. No feedback, so a paused room has no tail.
  const early = ctx.createDelay(0.15)
  early.delayTime.value = 0.077
  const bounce = ctx.createGain()
  bounce.gain.value = 0
  bed.connect(early).connect(bounce).connect(master)

  let lastTick = -1
  let previousZone: AirportSoundState['zone'] | null = null
  let previousMotion = 0

  // A single damped transient. Frequency sweeps are mechanical spin-down or tyre chirp.
  function hit(
    kind: 'sine' | 'triangle' | 'noise',
    from: number, to: number, volume: number, duration: number,
    offset = 0, attack = 0.005,
  ) {
    const t = ctx.currentTime + offset
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + attack)
    env.gain.exponentialRampToValueAtTime(0.00005, t + duration)
    env.connect(master)
    let voice: AudioScheduledSourceNode
    let pitch: AudioParam
    if (kind === 'noise') {
      const source = ctx.createBufferSource()
      source.buffer = noise
      const band = filter('bandpass', from, 1.2)
      source.connect(band).connect(env)
      source.start(t, (t * 2.81) % 3.5)
      voice = source
      pitch = band.frequency
    } else {
      const osc = ctx.createOscillator()
      osc.type = kind
      osc.connect(env)
      osc.start(t)
      voice = osc
      pitch = osc.frequency
    }
    pitch.setValueAtTime(from, t)
    pitch.exponentialRampToValueAtTime(to, t + duration * 0.8)
    voice.onended = () => { voice.disconnect(); env.disconnect() }
    voice.stop(t + duration)
  }

  const cueTimes = new Map<AirportCue, number>()
  function cue(name: AirportCue) {
    const t = ctx.currentTime
    if (t - (cueTimes.get(name) ?? -10) < (name === 'click' ? 0.065 : 0.18)) return
    cueTimes.set(name, t)
    switch (name) {
      case 'touch':
        // Main gear on both sides, rubber chirp, then the rolling wash.
        hit('noise', 221, 72, 0.616, 0.54)
        hit('sine', 88, 37, 0.0784, 0.57)
        hit('noise', 440, 87, 0.504, 0.36, 0.063)
        hit('noise', 2300, 530, 0.2632, 0.64, 0.029, 0.055)
        hit('sine', 881, 381, 0.014, 0.31, 0.056, 0.037)
        hit('noise', 821, 264, 0.2128, 1.23, 0.071, 0.18)
        break
      case 'dock':
        hit('noise', 1170, 270, 0.34, 0.45, 0, 0.055)
        hit('triangle', 122, 47, 0.11, 0.23, 0.119)
        hit('noise', 389, 212, 0.65, 0.27, 0.128)
        hit('noise', 1570, 781, 0.14, 0.16, 0.217)
        break
      case 'scan':
        hit('noise', 3100, 2160, 0.13, 0.06)
        hit('sine', 1630, 1630, 0.057, 0.125, 0.018, 0.024)
        break
      case 'ready':
        hit('noise', 860, 260, 0.2, 0.24)
        hit('sine', 939, 931, 0.053, 0.31, 0.034, 0.028)
        break
      case 'delay':
        for (const offset of [0, 0.164]) hit('triangle', 482, 461, 0.051, 0.15, offset, 0.024)
        break
      case 'click':
        hit('noise', 1950, 847, 0.24, 0.048, 0, 0.002)
        hit('sine', 382, 194, 0.033, 0.066)
        break
    }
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
    bed.gain.setTargetAtTime(.045 * Math.sqrt(speed) / (1 + 5 * jet), t, .08)
    const windSpeed = indoor ? 0 : ramp ? .09 : .19 + .41 * p
    rumble(.18 + .88 * jet, 118 + p * 261 * (cabin ? .38 : 1), .24)
    exhaust(jet * (cabin ? .1 : .35), 303 + 1087 * p * dist, .21)
    air(.08 + windSpeed * .32, cabin ? 388 : indoor ? 648 : 520 + 870 * windSpeed)
    const crowd = terminal ? 1 : cabin ? .49 : gate ? .21 : 0
    chatter(.19 * crowd, 735)
    vowels(.15 * crowd, 388)
    bounce.gain.setTargetAtTime(terminal ? .31 : belt ? .22 : .04, t, .16)
    const mechanical = belt ? 1 : taxi ? .49 : gate ? .39 : terminal ? .13 : 0
    wheels(mechanical * .29, belt ? 301 : 188 + 66 * p)
  }

  function fade(up: boolean) {
    master.gain.cancelScheduledValues(ctx.currentTime)
    if (up) master.gain.setTargetAtTime(.86, ctx.currentTime, .06)
    else master.gain.setValueAtTime(0, ctx.currentTime)
  }
  return { mix, cue, fade }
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
    if (active && ctx?.state === 'running' && !document.hidden) mixer?.cue(name)
  }
  function dispose() {
    disposed = true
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
