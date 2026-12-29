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

/** Two metal-on-metal impacts, both synthesized at the output sample rate.
 * Frequencies, damping and relative levels are sound design, not measurements. */
function strike(c: AudioContext, heavy: boolean) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * (heavy ? 0.193 : 0.076)), c.sampleRate)
  const out = buffer.getChannelData(0)
  const modes = heavy
    ? [
        [425, 0.49, 87],
        [953, 0.25, 39],
        [2073, 0.24, 58],
        [3731, 0.096, 34],
        [6988, 0.07, 93],
      ]
    : [
        [1452, 0.29, 132],
        [2947, 0.35, 153],
        [5077, 0.21, 91],
        [7842, 0.12, 161],
      ]
  let seed = 37,
    low = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / c.sampleRate
    seed = (1664525 * seed + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    low += 0.36 * (noise - low)
    let amp = (noise - low) * 0.39 * Math.exp(-t * 623)
    for (const [f, a, k] of modes) amp += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-k * t)
    // The tongue stops hard, then rings briefly in its guide.
    if (heavy && t > 0.008) amp += (0.35 * low + 0.17 * Math.sin(2 * Math.PI * 743 * t)) * Math.exp(-(t - 0.008) * 165)
    out[i] = amp * Math.min(1, t * 6600)
  }
  return buffer
}

export class Sound {
  muted = true
  private ctx?: AudioContext
  private sounds: AudioBuffer[] = []
  private voices = new Set<AudioBufferSourceNode>()
  private last = -1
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
      this.sounds = [strike(this.ctx, false), strike(this.ctx, true)]
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }
  play(heavy = false, i = 0) {
    const c = this.ctx
    if (!c || this.quiet || c.state !== 'running') return
    if (!heavy && c.currentTime - this.last < 0.021) return
    this.last = c.currentTime
    const source = c.createBufferSource(),
      gain = c.createGain()
    source.buffer = this.sounds[Number(heavy)]
    source.playbackRate.value = heavy ? 1 : 1.025 - i * 0.045
    gain.gain.value = heavy ? 0.51 : 0.278 - 0.026 * i
    source.connect(gain).connect(c.destination)
    this.voices.add(source)
    source.onended = () => {
      this.voices.delete(source)
      source.disconnect()
      gain.disconnect()
    }
    source.start()
  }
  stop = () => {
    for (const v of this.voices) v.stop()
    this.voices.clear()
  }
  close() {
    this.stop()
    void this.ctx?.close().catch(() => {})
    this.sounds = []
    this.ctx = undefined
    this.last = -1
  }
}
