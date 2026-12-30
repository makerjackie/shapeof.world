import { haptic } from '~/lib/app-bridge'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { FLAT, PITCH, SLOPE, STATIONS, TIP_RADIUS, TRAVEL } from './model'

// The last flank still touches the round nose for this much of the flat.
// At each pitch several pins can settle at once. Give that one contact a
// different mass, not a chorus of simultaneous clicks.
const atFlat = FLAT / 2 - (TIP_RADIUS * (Math.hypot(1, SLOPE) - 1)) / SLOPE
export function contacts(from: number, to: number) {
  const direction = Math.sign(to - from)
  return STATIONS.map((_, i) => TRAVEL - i * PITCH - direction * atFlat)
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => (x - from) * direction > 0 && (to - x) * direction >= 0)
    .sort((a, b) => (a.x - b.x) * direction)
}

/** Three metal-on-metal impacts, synthesized at the output sample rate.
 * Frequencies, damping and relative levels are sound design, not measurements. */
function strike(c: AudioContext, kind: 'pin' | 'stop' | 'latch') {
  const heavy = kind !== 'pin',
    latch = kind === 'latch'
  const duration = latch ? 0.118 : heavy ? 0.193 : 0.076
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate)
  const out = buffer.getChannelData(0)
  // Short, unequally spaced rebounds of the bolt in its guide or a pin
  // landing against a cut. They excite a much longer, quiet brass ring.
  // As the tongue snaps home, its short rebound stays inside the attack.
  // Keep the longer wooden door and final brass strikes distinct.
  const taps = latch
    ? [
        [0, 0.92, 610],
        [0.0027, 0.41, 320],
        [0.0091, 1.22, 386],
        [0.0106, 0.81, 258],
        [0.0181, 0.34, 291],
        [0.0264, 0.146, 303],
      ]
    : heavy
      ? [
          [0, 0.86, 340],
          [0.0051, 0.21, 120],
          [0.0214, 1, 263],
          [0.023, 0.73, 146],
          [0.039, 0.47, 218],
          [0.061, 0.17, 170],
          [0.074, 0.075, 75],
        ]
      : [
          [0, 0.97, 810],
          [0.0031, 0.39, 385],
          [0.0127, 0.76, 366],
          [0.0169, 0.43, 260],
          [0.0265, 0.22, 149],
        ]
  const modes = latch
    ? [
        [237, 0.96, 126],
        [423, 0.87, 164],
        [738, 0.74, 191],
        [1207, 0.67, 205],
        [2091, 0.32, 167],
        [2848, 0.27, 89],
        [3692, 0.29, 124],
        [4389, 0.18, 172],
        [6081, 0.21, 146],
        [7071, 0.18, 244],
        [9115, 0.125, 176],
      ]
    : heavy
      ? [
          [219, 0.89, 92],
          [369, 0.72, 141],
          [659, 0.52, 154],
          [1102, 0.46, 182],
          [2247, 0.14, 58],
          [3522, 0.11, 96],
          [3640, 0.15, 56],
          [4841, 0.114, 124],
          [6374, 0.165, 172],
          [7667, 0.2, 243],
          [8891, 0.096, 102],
        ]
      : [
          [410, 0.55, 216],
          [768, 0.58, 189],
          [1382, 0.41, 239],
          [2163, 0.31, 144],
          [3707, 0.18, 123],
          [4331, 0.43, 201],
          [4929, 0.4, 190],
          [5703, 0.31, 195],
          [6856, 0.16, 106],
          [8547, 0.18, 113],
        ]
  const drive = out.slice()
  let seed = 145
  for (const [start, strength, k] of taps) {
    const at = Math.round(start * c.sampleRate)
    const decay = Math.exp(-k / c.sampleRate)
    let prev = 0
    for (let i = at, a = strength; i < drive.length && a > 0.0002; i++, a *= decay) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const n = seed / 2147483648 - 1
      drive[i] += a * (n - prev * 0.16)
      prev = n
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = drive[i] * (latch ? 3.87 : heavy ? 2.64 : 3.18)
  // Damped body modes, excited by the actual transients above.
  for (const [f, a, k] of modes) {
    const theta = (2 * Math.PI * f) / c.sampleRate
    const r = Math.exp(-k / c.sampleRate)
    const g = a * Math.sin(theta),
      x = 2 * r * Math.cos(theta),
      y = r * r
    let u = 0,
      v = 0
    for (let i = 0; i < out.length; i++) {
      const s = g * drive[i] + u * x - v * y
      out[i] += s
      v = u
      u = s
    }
  }
  let peak = 0
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]))
  for (let i = 0; i < out.length; i++) out[i] *= (heavy ? 1.23 : 1.12) / peak
  return buffer
}

/** The ends of a dry wooden bar and the chatter of a hand file. */
function texture(c: AudioContext, file: boolean) {
  const sample = c.createBuffer(1, Math.ceil(c.sampleRate * (file ? 0.159 : 0.134)), c.sampleRate)
  const wave = sample.getChannelData(0)
  let s = 1929,
    low = 0,
    mid = 0,
    phase = 0
  for (let i = 0; i < wave.length; i++) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    const t = i / c.sampleRate,
      noise = s / 2147483648 - 1
    low += (noise - low) * 0.093
    mid += (noise - mid) * 0.387
    phase += (75 + 73 * Math.sin((Math.PI * t) / 0.159) + low * 197) / c.sampleRate
    if (file) {
      const pressure = Math.sin((Math.PI * t) / 0.159) ** 0.56
      const bite = (0.5 + 0.5 * Math.cos(phase * 2 * Math.PI)) ** 13
      wave[i] =
        pressure *
          ((mid - low) * (0.13 + 1.8 * bite) +
            0.14 * (noise - mid) * bite +
            (0.32 + mid * 0.83) * bite * Math.cos(phase * 19 * Math.PI)) +
        0.82 * mid * Math.exp(-t * 180) +
        0.027 * Math.sin(t * 14056) * pressure * (0.45 + bite)
    } else {
      const knock = (x: number) =>
        x < 0
          ? 0
          : (0.56 * Math.sin(1389 * x) + 0.24 * Math.sin(3384 * x) + 0.164 * Math.sin(6631 * x) + 0.34 * mid) *
            Math.exp(-108 * x)
      wave[i] =
        knock(t) +
        0.53 * knock(t - 0.017) +
        low * 0.61 * Math.exp(-24 * t) +
        0.17 * Math.sin(t * 980) * Math.exp(-34 * t)
    }
  }
  return sample
}
export class Sound {
  muted = true
  private ctx?: AudioContext
  private sounds: AudioBuffer[] = []
  private voices = new Set<AudioBufferSourceNode>()
  private last = -1
  private lastStop = -1
  private get quiet() {
    return this.muted || document.hidden || isWorldAudioMuted() || isWorldPaused()
  }
  wake = () => {
    if (this.quiet || !window.AudioContext) return
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' })
      } catch {
        return
      }
      this.sounds = [
        strike(this.ctx, 'pin'),
        strike(this.ctx, 'stop'),
        texture(this.ctx, false),
        texture(this.ctx, true),
        strike(this.ctx, 'latch'),
      ]
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }
  play(heavy = false, i = 0) {
    this.hit(heavy ? 'stop' : 'pin', i)
  }
  hit(what: 'pin' | 'wall' | 'latch' | 'stop' | 'wood' | 'file', i = 0, delay = 0) {
    if (what === 'pin' || what === 'latch') haptic(what === 'pin' ? 'tick' : 'thud')
    const c = this.ctx
    if (!c || this.quiet || c.state === 'closed') return
    const heavy = what !== 'pin' && what !== 'wall'
    if (!heavy && c.currentTime - this.last < 0.021) return
    // Reduced motion may open all three miniature doors in the same frame.
    // Identical, simultaneous impacts would add in phase and clip.
    if (what === 'stop' || what === 'latch') {
      const when = c.currentTime + delay
      if (when - this.lastStop < 0.021) return
      this.lastStop = when
    }
    this.last = c.currentTime
    const source = c.createBufferSource(),
      gain = c.createGain()
    source.buffer = this.sounds[{ pin: 0, wall: 0, stop: 1, wood: 2, file: 3, latch: 4 }[what]]
    // Vary the timbre of the five contacts without playing a scale.
    source.playbackRate.value = !heavy ? [1.02, 0.985, 1.047, 0.904, 0.934][i] : what === 'file' ? 1.012 - 0.021 * i : 1
    gain.gain.value =
      what === 'wood'
        ? 0.67
        : what === 'file'
          ? 0.256
          : what === 'latch'
            ? 0.606
            : heavy
              ? 0.51
              : what === 'wall'
                ? 0.17
                : 0.318 - 0.02 * i
    source.connect(gain).connect(c.destination)
    this.voices.add(source)
    source.onended = () => {
      this.voices.delete(source)
      source.disconnect()
      gain.disconnect()
    }
    source.start(c.currentTime + delay)
  }
  stop = () => {
    for (const v of this.voices) v.stop()
    this.voices.clear()
    this.last = -1
    this.lastStop = -1
  }
  close() {
    this.stop()
    void this.ctx?.close().catch(() => {})
    this.sounds = []
    this.ctx = undefined
    this.last = -1
  }
}
