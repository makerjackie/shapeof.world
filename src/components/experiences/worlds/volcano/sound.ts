/** Sound made on the spot, no recordings: a deep rumble, hissing gas, single bubbles, and thunder after a flash. */
import { haptic } from '~/lib/app-bridge'
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private rumble: GainNode | null = null
  private low: BiquadFilterNode | null = null
  private hiss: GainNode | null = null
  private noise: AudioBuffer | null = null
  private next = 0
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.context.currentTime, on ? 0.8 : 0.1) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; const guard = c.createDynamicsCompressor(); guard.threshold.value = -14; guard.ratio.value = 8; master.connect(guard).connect(c.destination)
    const noise = this.noise = c.createBuffer(2, c.sampleRate * 6, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; const n = c.sampleRate >> 2; for (let k = 0; k < n; k++) { const f = k / n; d[k] = d[k] * f + d[d.length - n + k] * (1 - f) } }
    const source = (rate: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.loopEnd = 5.75; s.playbackRate.value = rate; s.start(0, Math.random() * 5); return s }, gain = () => { const g = c.createGain(); g.gain.value = 0; g.connect(master); return g }, filter = (type: BiquadFilterType, f: number, q: number) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
    this.low = filter('lowpass', 70, 0.8); const second = filter('lowpass', 150, 0.5); this.rumble = gain(); source(0.7).connect(this.low).connect(second).connect(this.rumble)
    const high = filter('highpass', 1900, 0.4), top = filter('lowpass', 7200, 0.3); this.hiss = gain(); source(1).connect(high).connect(top).connect(this.hiss)
  }
  /** All from 0 to 1. */
  update({ rumble, hiss, bubbles }: { rumble: number; hiss: number; bubbles: number }) {
    const c = this.context; if (!c || !this.rumble || !this.low || !this.hiss || c.state !== 'running') return
    const t = c.currentTime, roll = 1 + 0.22 * Math.sin(t * 1.3) * Math.sin(t * 0.47) + 0.1 * Math.sin(t * 9.1); this.rumble.gain.setTargetAtTime(rumble * 3.2 * roll, t, 0.12); this.low.frequency.setTargetAtTime(46 + 70 * rumble, t, 0.3); this.hiss.gain.setTargetAtTime(hiss * 0.07, t, 0.06)
    if (bubbles > 0.02 && t > this.next) { this.bubble(bubbles); this.next = t + (0.03 + Math.random() * 0.34) / (0.25 + bubbles * 1.6) }
  }
  /** A bubble rings like a small bell that slides upwards. */
  private bubble(many: number) {
    const c = this.context!, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), pan = c.createStereoPanner(), f = 190 + 620 * Math.random() ** 2, long = 0.05 + 0.08 * Math.random(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.8), t + long); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 + 0.08 * many * Math.random(), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + long); pan.pan.value = Math.random() * 1.2 - 0.6; o.connect(g).connect(pan).connect(this.master!); o.start(t); o.stop(t + long + 0.02)
  }
  private burst(loud: number, low: number, long: number, wait: number) {
    const c = this.context; if (!c || !this.noise || c.state !== 'running') return; const t = c.currentTime + wait, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 0.8; b.type = 'lowpass'; b.Q.value = 0.5; b.frequency.setValueAtTime(low * 5, t); b.frequency.exponentialRampToValueAtTime(low, t + long * 0.45); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.03); g.gain.setTargetAtTime(loud * 0.3, t + 0.09, 0.16); g.gain.setTargetAtTime(0.0001, t + long * 0.35, long * 0.2); s.connect(b).connect(g).connect(this.master!); s.start(t, Math.random() * 3); s.stop(t + long + 0.3)
  }
  /** Thunder comes a moment after the flash. */
  thunder() { this.burst(0.75, 95, 2.6, 0.35 + Math.random() * 0.5) }
  bang() { haptic('thud'); this.burst(2, 120, 3.4, 0) }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
