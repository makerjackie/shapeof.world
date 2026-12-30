/**
 * All sound is made on the spot: a deep rumble that follows the ground, the crack of the rock, and a knock on wood for the alert.
 * The knock is meant to sound like nothing any country uses for a real earthquake alert.
 */
import { haptic } from '~/lib/app-bridge'
export class Ground {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private rumble: GainNode | null = null
  private low: BiquadFilterNode | null = null
  private noise: AudioBuffer | null = null
  private on = false
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.7 : 0, this.context.currentTime, on ? 0.4 : 0.08) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(), press = c.createDynamicsCompressor(); master.gain.value = 0; master.connect(press).connect(c.destination)
    const noise = this.noise = c.createBuffer(2, c.sampleRate * 5, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); let low = 0; for (let k = 0; k < d.length; k++) { low += (Math.random() * 2 - 1 - low) * 0.03; d[k] = low * 4 } const n = c.sampleRate >> 2; for (let k = 0; k < n; k++) { const f = k / n; d[k] = d[k] * f + d[d.length - n + k] * (1 - f) } }
    const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.loopEnd = 4.75; this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 70; this.low.Q.value = 0.8; this.rumble = c.createGain(); this.rumble.gain.value = 0; s.connect(this.low).connect(this.rumble).connect(master); s.start()
  }
  private get ready() { return this.on && this.context?.state === 'running' ? this.context : null }
  /** How hard the ground moves right now, 0 to 1. */
  level(v: number) { if (v > 0.12) haptic('rumble', v); const c = this.context; if (!c || !this.rumble || !this.low) return; const k = Math.min(1, Math.max(0, v)); this.rumble.gain.setTargetAtTime(k * 1.5, c.currentTime, 0.09); this.low.frequency.setTargetAtTime(48 + 90 * k, c.currentTime, 0.2) }
  private tone(from: number, to: number, long: number, loud: number, at = 0, kind: OscillatorType = 'sine') { const c = this.ready; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = kind; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(this.master!); o.start(t); o.stop(t + long + 0.05); o.addEventListener('ended', () => { o.disconnect(); g.disconnect() }) }
  private grit(long: number, loud: number, pitch: number) { const c = this.ready; if (!c || !this.noise) return; const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 0.9; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long); s.connect(f).connect(g).connect(this.master!); s.start(t, Math.random() * 3); s.stop(t + long + 0.05); s.addEventListener('ended', () => { s.disconnect(); f.disconnect(); g.disconnect() }) }
  /** The rock lets go. */
  crack(magnitude: number) { const k = Math.min(1, Math.max(0.05, (magnitude - 4) / 3.2)); haptic('thud', 0.3 + 0.7 * k); this.grit(0.12 + 0.5 * k, 3.2 * k, 900 - 500 * k); this.tone(46 + 60 * (1 - k), 26, 0.3 + 1.5 * k, 0.9 * k) }
  /** Rock under strain. */
  creak(strain: number) { this.grit(0.09, 0.5 + strain * 0.6, 260 + 240 * Math.random()) }
  /** Three knocks on a wooden block. */
  knock() { for (const at of [0, 0.3, 0.45]) { this.tone(740, 690, 0.09, 0.32, at, 'triangle'); this.tone(1180, 1120, 0.05, 0.12, at) } }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
