/** Original procedural effects. One user gesture starts the mixer, no downloaded audio. */
import { haptic } from '~/lib/app-bridge'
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

  // Decorrelated bands drawn from one stereo buffer. White noise has no seam at the wrap.
  const noise = ctx.createBuffer(2, Math.round(ctx.sampleRate * 4.91), ctx.sampleRate)
  let seed = 1733
  for (let ch = 0; ch < 2; ch++) {
    const samples = noise.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      samples[i] = seed / 2147483648 - 1
    }
  }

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

  function rotation(type: OscillatorType) {
    const src = ctx.createOscillator()
    src.type = type
    src.start()
    return layer(src, src.frequency)
  }

  const rumble = wind(0, 'lowpass', -1)
  const exhaust = wind(1.32, 'bandpass', 0.79)
  const air = wind(2.2, 'bandpass', 0.88)
  const chatter = wind(2.93, 'bandpass', 2.2)
  const vowels = wind(0.51, 'bandpass', 3.8)
  const wheels = wind(3.82, 'bandpass', 1.4)
  const spool = rotation('triangle')
  const compressor = rotation('sine')
  const drive = rotation('triangle')

  // A brief return off the floor and walls. No feedback, so a paused room has no tail.
  const early = ctx.createDelay(0.15)
  early.delayTime.value = 0.077
  const bounce = ctx.createGain()
  bounce.gain.value = 0
  bed.connect(early).connect(bounce).connect(master)

  let nextReverse = 0
  let warningCount = 0
  let nextRoller = 0
  let lastTick = -1
  let previousZone: AirportSoundState['zone'] | null = null
  let previousMotion = 0

  // A single damped transient. Frequency sweeps are mechanical spin-down or tyre chirp.
  function hit(
    kind: 'sine' | 'triangle' | 'noise',
    from: number, to: number, volume: number, duration: number,
    offset = 0, attack = 0.005, out: AudioNode = master,
  ) {
    const t = ctx.currentTime + offset
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + attack)
    env.gain.exponentialRampToValueAtTime(0.00005, t + duration)
    env.connect(out)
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
        hit('noise', 221, 72, 1.1, 0.54)
        hit('sine', 88, 37, 0.14, 0.57)
        hit('noise', 440, 87, 0.9, 0.36, 0.063)
        hit('noise', 2300, 530, 0.47, 0.64, 0.029, 0.055)
        hit('sine', 881, 381, 0.025, 0.31, 0.056, 0.037)
        hit('noise', 821, 264, 0.38, 1.23, 0.071, 0.18)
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
        hit('noise', 1950, 847, 0.17, 0.048, 0, 0.002)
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
      if (previousZone !== zone || !previousMotion) {
        warningCount = 0
        nextReverse = t + 1.4
        nextRoller = t + 0.06
      }
      previousZone = zone
      previousMotion = speed
      bed.gain.setTargetAtTime(Math.sqrt(speed), t, speed ? 0.08 : 0.024)
    }
    if (!speed) return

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
    const flutter = Math.sin(t * 4.3 + 0.6 * Math.sin(t * 3.7))
    const gust = 1 + 0.11 * Math.sin(t * 1.7) + 0.075 * flutter
    const windSpeed = indoor ? 0 : ramp ? 0.09 : 0.19 + 0.41 * p
    const whine = 102 + p * 268 + 1.6 * flutter
    rumble(0.18 + 0.88 * jet * gust, 118 + p * 261 * (cabin ? 0.38 : 1), 0.24)
    exhaust(jet * (cabin ? 0.1 : 0.35) * gust, 303 + 1087 * p * dist, 0.21)
    spool(jet * 0.043, whine, 0.34)
    compressor(jet * (cabin ? 0.003 : 0.011), 502 + p * 1317 + 7 * flutter, 0.47)
    air((0.08 + windSpeed * 0.32) * gust, cabin ? 388 : indoor ? 648 : 520 + 870 * windSpeed)

    const crowd = terminal ? 1 : cabin ? 0.49 : gate ? 0.21 : 0.018
    const syllable = 0.61 + 0.18 * Math.sin(7.2 * t) + 0.17 * Math.sin(t * 13.7)
    chatter(0.35 * crowd * syllable, 735 + 212 * Math.sin(3.1 * t) + 87 * flutter)
    vowels(0.25 * crowd * (1.19 - syllable), 388 + 79 * Math.sin(t * 6.2))
    bounce.gain.setTargetAtTime(terminal ? 0.31 : belt ? 0.22 : 0.04, t, 0.16)

    const mechanical = belt ? 1 : taxi ? 0.49 : gate ? 0.39 : terminal ? 0.13 : 0
    wheels(mechanical * 0.29, belt ? 301 : 188 + 66 * p)
    drive(mechanical * (0.026 + 0.003 * flutter), (belt ? 113 : 69 + 19 * p) + 0.8 * flutter)

    // No timer or queued event can fire later in a different chapter.
    if (belt && t >= nextRoller) {
      nextRoller = t + 0.36 + 0.035 * flutter
      hit('noise', 1020, 259, 0.18, 0.16, 0, 0.004, bed)
      hit('triangle', 220, 109, 0.025, 0.11, 0.017, 0.004, bed)
    } else if (gate && t >= nextReverse) {
      warningCount = (warningCount + 1) % 3
      nextReverse = t + (warningCount ? 0.56 : 8.6 + 2 * flutter)
      hit('sine', 1075, 1060, 0.012, 0.25, 0, 0.049, bed)
    }
  }

  function fade(up: boolean) {
    master.gain.setTargetAtTime(up ? 0.86 : 0, ctx.currentTime, up ? 0.06 : 0.016)
  }
  return { mix, cue, fade }
}

export function createAirportSound() {
  let ctx: AudioContext | undefined
  let mixer: ReturnType<typeof makeMixer> | undefined
  let active = false
  let disposed = false
  let idle: ReturnType<typeof setTimeout> | undefined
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
    clearTimeout(idle)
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
    clearTimeout(idle)
    mixer?.fade(false)
    if (ctx) idle = setTimeout(() => {
      if (!active) void ctx?.suspend().catch(() => {})
    }, 110)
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
    active = false
    clearTimeout(idle)
    if (ctx) {
      document.removeEventListener('visibilitychange', visibility)
      void ctx.close().catch(() => {})
    }
    ctx = undefined
    mixer = undefined
  }
  return { enable, mute, update, cue, dispose }
}
