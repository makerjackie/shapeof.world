import { noiseBuffer } from '~/lib/ambient-audio'
/** Sound made on the spot, no recordings: a deep rumble, hissing gas, and thunder after a flash. */
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private rumble: GainNode | null = null
  private low: BiquadFilterNode | null = null
  private hiss: GainNode | null = null
  private noise: AudioBuffer | null = null
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.context.currentTime, on ? 0.2 : .002) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; const guard = c.createDynamicsCompressor(); guard.threshold.value = -14; guard.ratio.value = 8; master.connect(guard).connect(c.destination)
    const noise = this.noise = noiseBuffer(c, 4201)
    const source = (rate: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 5); return s }, gain = () => { const g = c.createGain(); g.gain.value = 0; g.connect(master); return g }, filter = (type: BiquadFilterType, f: number, q: number) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
    this.low = filter('lowpass', 70, 0.8); const second = filter('lowpass', 150, 0.5); this.rumble = gain(); source(0.7).connect(this.low).connect(second).connect(this.rumble)
    const high = filter('highpass', 1900, 0.4), top = filter('lowpass', 7200, 0.3); this.hiss = gain(); source(1).connect(high).connect(top).connect(this.hiss)
  }
  /** All from 0 to 1. */
  update({ rumble, hiss, bubbles }: { rumble: number; hiss: number; bubbles: number }) {
    const c = this.context; if (!c || !this.rumble || !this.low || !this.hiss || c.state !== 'running') return
    const t = c.currentTime
    this.rumble.gain.setTargetAtTime(.044 * Math.sqrt(rumble), t, .12)
    this.low.frequency.setTargetAtTime(78 + 46 * rumble, t, .3)
    this.hiss.gain.setTargetAtTime(.002 * hiss + .0008 * bubbles, t, .06)
  }
  private burst(loud: number, low: number, long: number, wait: number) {
    const c = this.context; if (!c || !this.noise || c.state !== 'running') return; const t = c.currentTime + wait, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 0.8; b.type = 'lowpass'; b.Q.value = 0.5; b.frequency.setValueAtTime(low * 5, t); b.frequency.exponentialRampToValueAtTime(low, t + long * 0.45); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.03); g.gain.setTargetAtTime(loud * 0.3, t + 0.09, 0.16); g.gain.setTargetAtTime(0.0001, t + long * 0.35, long * 0.2); s.connect(b).connect(g).connect(this.master!); s.start(t, Math.random() * 3); s.stop(t + long + 0.3)
  }
  /** Thunder comes a moment after the flash. */
  thunder() { this.burst(0.75, 95, 2.6, 0.35 + Math.random() * 0.5) }
  bang() { this.burst(1.2, 120, 3.4, 0) }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
