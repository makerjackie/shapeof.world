import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { seed, TAU } from './geometry'
import { clamp } from './model'
import type { Ride } from './ride'

/** A short, irregular two-part impulse, first the steel catch, then its timber mounting. */
function strike(c: AudioContext, pawl: boolean) {
  const buffer = c.createBuffer(1, Math.round(0.24 * c.sampleRate), c.sampleRate)
  const data = buffer.getChannelData(0),
    random = seed(pawl ? 63 : 114)
  let wood = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / c.sampleRate,
      u = Math.max(0, t - (pawl ? 0.026 : 0.014))
    const n = random() * 2 - 1
    wood += 0.155 * (n - wood)
    const onset = Math.min(1, t * 3400),
      ring = (s: number, f: number, decay: number) => Math.sin(s * f * TAU) * Math.exp(-s * decay)
    const metal = 0.19 * ring(t, 844, 43) + 0.096 * ring(t, 1471, 29) + 0.041 * ring(t, 3278, 37) + 0.052 * ring(t, 2897, 52)
    const impact = 0.4 * n * Math.exp(-t * 380) + 0.44 * wood * Math.exp(-t * 59)
    const bearing =
      0.32 * ring(u, pawl ? 354 : 201, 69) + 0.145 * ring(u, 104, 41) + 0.48 * wood * Math.min(1, u * 2000) * Math.exp(-u * 73)
    data[i] = onset * (bearing + impact * (pawl ? 0.82 : 0.48) + metal * (pawl ? 1 : 0.14))
  }
  return buffer
}

function makeSound(c: AudioContext) {
  const master = c.createGain()
  master.gain.value = 0.52
  master.connect(c.destination)
  const bed = c.createBuffer(2, Math.round(c.sampleRate * 3.4), c.sampleRate)
  const random = seed(61)
  for (let ch = 0; ch < 2; ch++) {
    const samples = bed.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1
  }
  function layer(f: number, q: number, rate: number) {
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      level = c.createGain()
    filter.type = 'lowpass'
    filter.frequency.value = f
    filter.Q.value = q
    level.gain.value = 0
    source.buffer = bed
    source.loop = true
    source.playbackRate.value = rate
    source.connect(filter).connect(level).connect(master)
    source.start(0, random() * 2)
    return { source, filter, gain: level.gain }
  }
  return {
    c,
    master,
    chain: strike(c, true),
    wheel: strike(c, false),
    roll: layer(125, 4, 0.58),
    wind: layer(570, 0.5, 1),
    shore: layer(1570, -3, 0.81),
  }
}

/** Playback is unlocked only by a gesture. Nothing is scheduled on a repeating timer. */
export class RideSound {
  private sound?: ReturnType<typeof makeSound>
  private music = getSiteBgmController()
  private events = new AbortController()
  private subscriptions: (() => void)[]
  private previous = ''
  private tooth = 0
  private joint = 0
  private last = -1
  private lastRoll = -1
  private random = seed(18907)
  private get muted() {
    return document.hidden || this.music.isMuted() || isWorldAudioMuted() || isWorldPaused()
  }
  constructor() {
    const refresh = () => {
      if (this.music.isActive()) this.music.yieldPlayback()
      if (!this.sound) return
      const { c, master } = this.sound
      master.gain.setTargetAtTime(this.muted ? 0 : 0.52, c.currentTime, 0.013)
    }
    refresh()
    const wake = () => {
      if (this.muted || !window.AudioContext) return
      this.sound ??= makeSound(new window.AudioContext())
      if (this.sound.c.state === 'suspended') void this.sound.c.resume().catch(() => {})
    }
    const { signal } = this.events
    for (const event of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(event, wake, { signal, capture: true })
    document.addEventListener('visibilitychange', refresh, { signal })
    this.subscriptions = [this.music.subscribe(refresh), subscribeWorldPlayback({ onPause: refresh, onResume: refresh })]
  }
  update(ride: Ride) {
    const tooth = Math.floor(ride.train.s / 0.657),
      joint = Math.floor(ride.train.s / 4.67)
    const step = this.previous === ride.page
    const chain = step && ride.page === 'lift' && tooth > this.tooth
    const track = step && ride.page === 'drop' && ride.playing && joint !== this.joint
    this.tooth = tooth
    this.joint = joint
    this.previous = ride.page
    if (!this.sound) return
    const { c, master, roll, wind, shore } = this.sound,
      now = c.currentTime
    const moving = ride.playing && !ride.paused && !ride.held
    const v = moving ? Math.abs(ride.page === 'loops' ? ride.droplet.train.v : ride.train.v) : 0
    if ((chain || track) && !this.muted && now - this.last > 0.049) {
      const hit = c.createBufferSource(),
        gain = c.createGain()
      hit.buffer = chain ? this.sound.chain : this.sound.wheel
      hit.playbackRate.value = (chain ? 0.85 : 0.72 + v * 0.015) + this.random() * 0.099
      gain.gain.value = chain ? 0.48 + this.random() * 0.18 : 0.114 + v * 0.0076
      hit.connect(gain).connect(master)
      hit.start()
      this.last = now
    }
    if (now - this.lastRoll < 0.029 && v > 0) return
    const speed = clamp(v / 25)
    roll.gain.setTargetAtTime(0.95 * speed, now, 0.044)
    roll.filter.frequency.setTargetAtTime(61 + speed * 145, now, 0.082)
    roll.source.playbackRate.setTargetAtTime(0.36 + speed * 0.85, now, 0.072)
    wind.gain.setTargetAtTime(0.249 * speed ** 1.8, now, 0.115)
    wind.filter.frequency.setTargetAtTime(405 + 790 * speed, now, 0.071)
    shore.gain.setTargetAtTime(moving || ride.climbing ? 0.045 : 0, now, moving ? 0.33 : 0.2)
    this.lastRoll = now
  }
  dispose() {
    this.events.abort()
    this.subscriptions.forEach((unsubscribe) => unsubscribe())
    if (this.sound) void this.sound.c.close().catch(() => {})
  }
}
