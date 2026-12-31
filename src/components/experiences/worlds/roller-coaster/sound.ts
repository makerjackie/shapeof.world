import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioBlocked, subscribeWorldAudio } from '~/lib/world-playback'
import { AXLE } from './experiments'
import { seed, TAU } from './geometry'
import { clamp, load, smooth } from './model'
import type { Ride } from './ride'

/** A short, irregular two-part impulse, first the steel catch, then its timber mounting. */
function strike(c: AudioContext, pawl: boolean) {
  const buffer = c.createBuffer(1, Math.round(0.24 * c.sampleRate), c.sampleRate)
  const data = buffer.getChannelData(0),
    random = seed(pawl ? 63 : 114)
  let wood = 0,
    grit = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / c.sampleRate,
      u = Math.max(0, t - (pawl ? 0.026 : 0.014))
    const n = random() * 2 - 1
    wood += 0.155 * (n - wood)
    const onset = Math.min(1, t * 3400),
      ring = (s: number, f: number, decay: number) => Math.sin(s * f * TAU) * Math.exp(-s * decay)
    const metal = 0.19 * ring(t, 844, 43) + 0.096 * ring(t, 1471, 29) + 0.041 * ring(t, 3278, 37) + 0.052 * ring(t, 2897, 52)
    grit += 0.37 * (n - grit)
    const drag = Math.max(t - 0.013, 0)
    const scrape = (grit - wood) * 2.4 * Math.min(1, drag * 139) * Math.exp(-51 * drag)
    const impact = 0.51 * n * Math.exp(-t * 324) + 0.58 * wood * Math.exp(-t * 52)
    const bearing =
      0.32 * ring(u, pawl ? 354 : 201, 69) + 0.145 * ring(u, 104, 41) + 0.48 * wood * Math.min(1, u * 2000) * Math.exp(-u * 73)
    const rumble = 0.21 * ring(t, 93, 46) + 0.12 * ring(u, 137, 37)
    data[i] = onset * (bearing + impact * (pawl ? 0.86 : 0.63) + metal * (pawl ? 0.81 : 0.085) + (pawl ? 0.56 * scrape : rumble))
  }
  return buffer
}

/** Short distant cheers under the canopy. Independent vowel glides,
 * handclaps and a few early reflections, triggered once at the platform. */
function platform(c: AudioContext) {
  const random = seed(936),
    rate = 16000
  const buffer = c.createBuffer(2, Math.round(2.61 * rate), rate)
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1)
  for (let i = 0; i < 77; i++) {
    const clap = i >= 29,
      pan = 0.09 + 0.82 * random()
    const start = Math.floor((clap ? 1.78 : 0.84) * rate * random())
    const count = Math.floor(rate * (clap ? 0.061 : 0.45 + 0.89 * random()))
    const base = 203 + random() * 241,
      rise = 48 + random() * 173
    let p = 0,
      voice = 0
    for (let j = 0; j < count; j++) {
      const t = j / count,
        wave = 4 * t * (1 - t),
        noise = random() - 0.5
      p += ((base + rise * wave + noise * 17) * TAU) / rate
      const a = Math.sin(p),
        b = a * Math.cos(p)
      const s = clap ? noise * (1 - t) ** 6 * 0.131 : 0.018 * wave * (a * 0.78 + b * 0.63 + 0.083 * a * a * a + noise * 0.41)
      voice += 0.59 * (s - voice)
      left[start + j] += voice * pan
      right[start + j] += voice * (1 - pan)
    }
  }
  for (const samples of [left, right]) {
    for (let j = 1720; j < samples.length; j++) samples[j] += 0.21 * samples[j - 811] + 0.17 * samples[j - 1717]
  }
  return buffer
}

function makeSound(c: AudioContext) {
  const master = c.createGain()
  master.gain.value = 0.52
  master.connect(c.destination)
  const bed = c.createBuffer(2, Math.round(c.sampleRate * 6.31), c.sampleRate)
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
    timber: layer(88, 6, 0.86),
    bearing: layer(493, 2, 0.73),
    brake: layer(2311, -3, 0.62),
    wind: layer(570, 0.5, 1),
    shore: layer(1127, -3, 0.81),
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
  private trailing = 0
  private cheers?: AudioBuffer
  private preparing?: number
  private last = -1
  private lastRoll = -1
  private random = seed(18907)
  private oneShots = new Set<AudioBufferSourceNode>()
  private phase = ''
  private caught = false
  private fixed = true
  private contact = false
  private previousS = -Infinity
  private frozen = false
  private designStamp = ''
  private lastClick = -1
  private get muted() {
    return document.hidden || this.music.isMuted() || isWorldAudioBlocked()
  }
  constructor() {
    const refresh = () => {
      if (this.music.isActive()) this.music.yieldPlayback()
      if (!this.sound) return
      const { c, master } = this.sound
      const gain = master.gain
      gain.cancelScheduledValues(c.currentTime)
      if (this.muted) {
        gain.setValueAtTime(0, c.currentTime)
        for (const node of this.oneShots) node.stop()
        this.oneShots.clear()
      } else gain.setTargetAtTime(0.52, c.currentTime, 0.013)
    }
    refresh()
    const wake = () => {
      if (this.muted || !window.AudioContext) return
      if (!this.sound) {
        this.sound = makeSound(new window.AudioContext())
        const context = this.sound.c
        // Prepare the short terminal sound off the input event.
        this.preparing = window.setTimeout(() => {
          if (!this.muted) this.cheers = platform(context)
        }, 330)
      }
      if (this.sound.c.state === 'suspended') void this.sound.c.resume().catch(() => {})
    }
    const { signal } = this.events
    for (const event of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(event, wake, { signal, capture: true })
    // The site's sound button may have just lifted the mute on this click.
    window.addEventListener('click', wake, { signal })
    document.addEventListener('visibilitychange', refresh, { signal })
    this.subscriptions = [this.music.subscribe(refresh), subscribeWorldAudio(refresh)]
  }
  private hit(metal: boolean, rate: number, volume: number, buffer?: AudioBuffer) {
    if (!this.sound || this.muted) return
    const { c, master } = this.sound
    const node = c.createBufferSource(),
      out = c.createGain()
    node.buffer = buffer ?? (metal ? this.sound.chain : this.sound.wheel)
    node.playbackRate.value = rate
    out.gain.value = volume
    node.connect(out).connect(master)
    node.start()
    this.oneShots.add(node)
    node.onended = () => {
      this.oneShots.delete(node)
      out.disconnect()
      node.disconnect()
    }
  }
  update(ride: Ride) {
    const c = ride.circuit,
      { page } = ride
    const onBoard = page === 'ride'
    const frozen = ride.held || ride.paused
    if (frozen && !this.frozen) for (const node of this.oneShots) node.stop()
    this.frozen = frozen
    const same = this.previous === page
    const m = ride.park ? c.train : page === 'loops' ? ride.droplet.train : ride.train
    const tooth = Math.floor(m.s / (onBoard ? 0.328 : 0.657))
    // Both axles cross each joint at their actual positions, including a rollback.
    const at = onBoard ? c.position : m.s,
      joint = Math.floor((at + AXLE) / 4.67),
      trailing = Math.floor((at - AXLE) / 4.67)
    const onChain = page === 'lift' || (onBoard && c.state === 'chain')
    const chain = same && onChain && tooth > this.tooth
    const rolling = ride.playing && !ride.held && !ride.paused
    const track = same && rolling && !onChain && (joint !== this.joint || trailing !== this.trailing) && Math.abs(m.s - this.previousS) < 4
    const speed = rolling ? Math.abs(m.v) : 0
    const phase = ride.park ? c.state : ''
    const rail = ride.park ? c.route.rail : page === 'loops' ? ride.droplet.rail : ride.course.rail
    const normal = load(rail.at(at), speed)
    const crest =
      same &&
      ((ride.ready && this.previousS < 0) ||
        (onBoard && phase === 'coast' && this.phase === 'chain') ||
        (ride.park && c.route.peaks.some((s, i) => i > 0 && i % 2 === 0 && m.s >= s && this.previousS < s)) ||
        (page === 'drop' && m.s > ride.course.summit && this.previousS <= ride.course.summit))
    const caught = page === 'wheels' && ride.axle.fixed && ride.axle.latched
    const contact = (page === 'top' && ride.fall >= 1) || (page === 'spring' && ride.riderLoad < -0.5)
    const design =
      page === 'build'
        ? c.route.heights.join('/')
        : page === 'loops'
          ? String(Math.round(ride.shape * 7))
          : page === 'drop'
            ? String(Math.floor(ride.course.height))
            : page === 'spring'
              ? String(Math.round(ride.bend * 6))
              : ''
    // Register each contact before any audio check so the app motor also works in silence.
    if (crest) {
      haptic('tap', 0.34)
      if (ride.ready || this.phase === 'chain') this.hit(true, 0.61, 0.36)
      else this.hit(false, 0.71, 0.068)
    } else if (chain) {
      haptic('tick', 0.29)
      const now = performance.now()
      if (now - this.last > 48) {
        this.hit(true, 0.846 + this.random() * 0.141, 0.393 + this.random() * 0.165)
        this.last = now
      }
    } else if (same && caught && !this.caught) {
      haptic('thud', 0.72)
      this.hit(true, 0.456, 0.87)
    } else if (same && onBoard && phase === 'lights' && this.phase === 'braking' && this.cheers) {
      this.hit(false, 1, 0.51, this.cheers)
    } else if (same && phase === 'parked' && this.phase === 'lights') {
      haptic('tap', 0.85)
      this.hit(true, 1.28, 0.42)
    } else if (same && page === 'wheels' && ride.axle.fixed !== this.fixed) {
      this.hit(true, ride.axle.fixed ? 0.725 : 1.122, 0.61)
    } else if (same && contact && !this.contact) {
      haptic('tap', 0.42)
      this.hit(false, 0.524, 0.67)
    } else if (same && design && design !== this.designStamp && !ride.playing) {
      const t = performance.now()
      if (t - this.lastClick > 80) {
        this.hit(false, 1.65, 0.224)
        this.lastClick = t
      }
    } else if (track && speed > 3.9) {
      const first = joint !== this.joint
      const pressure = 0.29 + 0.71 * smooth((Math.abs(normal) - 0.019) / 1.08)
      const power = (onBoard ? 0.118 : 0.084) + speed * 0.0055
      this.hit(false, (first ? 0.644 : 0.773) + speed * 0.011 + this.random() * 0.16, power * pressure * (first ? 0.96 : 0.69))
    }
    this.tooth = tooth
    this.joint = joint
    this.trailing = trailing
    this.previous = page
    this.previousS = m.s
    this.contact = contact
    this.phase = phase
    this.caught = caught
    this.fixed = ride.axle.fixed
    this.designStamp = design
    if (!this.sound) return
    const { c: context, roll, timber, bearing, brake, wind, shore } = this.sound
    const now = context.currentTime
    if (now - this.lastRoll < 0.022 && speed > 0) return
    // No free-running amplitude envelopes. Speed sets the spectrum; unloading
    // the running wheels at a crest briefly cuts the rumble and the wind.
    const airborne = !onChain && normal < 0.36
    const fraction = clamp(speed / 25),
      quiet = airborne ? 0.084 + 0.916 * smooth((normal + 0.048) / 0.41) : 1
    const near = onBoard ? 1 : page === 'build' ? 0.46 : 0.74
    const coeff = quiet * near * (onChain ? 0.29 : 1)
    const level = coeff * fraction
    const brakes = rolling && phase === 'braking'
    roll.gain.setTargetAtTime(1.21 * level, now, 0.037)
    roll.filter.frequency.setTargetAtTime(69 + fraction * 149, now, 0.057)
    roll.source.playbackRate.setTargetAtTime(0.34 + fraction * 0.914, now, 0.066)
    timber.gain.setTargetAtTime(0.56 * level * (0.7 + 0.48 * clamp(normal / 3)), now, 0.049)
    timber.filter.frequency.setTargetAtTime(52 + fraction * 51, now, 0.096)
    bearing.gain.setTargetAtTime(0.174 * level, now, 0.044)
    bearing.filter.frequency.setTargetAtTime(286 + fraction * 631, now, 0.071)
    brake.gain.setTargetAtTime(brakes ? 0.079 * fraction ** 0.49 : 0, now, 0.091)
    wind.gain.setTargetAtTime(0.327 * coeff * fraction ** 1.62, now, 0.082)
    wind.filter.frequency.setTargetAtTime(359 + 790 * fraction, now, 0.098)
    shore.gain.setTargetAtTime(rolling || ride.climbing ? 0.038 : 0, now, 0.178)
    this.lastRoll = now
  }
  dispose() {
    window.clearTimeout(this.preparing)
    this.oneShots.clear()
    this.events.abort()
    this.subscriptions.forEach((unsubscribe) => unsubscribe())
    if (this.sound) void this.sound.c.close().catch(() => {})
  }
}
