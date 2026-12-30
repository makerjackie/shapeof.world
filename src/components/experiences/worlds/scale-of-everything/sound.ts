/** Sound made on the spot, no recordings: a note for every power of ten, deeper the wider the view, and a breath of wind while flying. */
import { haptic } from '~/lib/app-bridge'
import { DECADES, LOW } from './axis'

const SCALE = [0, 2, 4, 7, 9]
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private wind: GainNode | null = null
  private tone: BiquadFilterNode | null = null
  private closed = false
  private rung = 0

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.3 : 0.08) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; const guard = c.createDynamicsCompressor(); guard.threshold.value = -16; guard.ratio.value = 6; master.connect(guard).connect(c.destination)
    const noise = c.createBuffer(2, c.sampleRate * 5, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); let low = 0; for (let k = 0; k < d.length; k++) { low += (Math.random() * 2 - 1 - low) * 0.12; d[k] = low } const n = c.sampleRate >> 2; for (let k = 0; k < n; k++) { const f = k / n; d[k] = d[k] * f + d[d.length - n + k] * (1 - f) } }
    const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.loopEnd = 4.75; s.start(); const tone = this.tone = c.createBiquadFilter(); tone.type = 'bandpass'; tone.frequency.value = 400; tone.Q.value = 0.7; const wind = this.wind = c.createGain(); wind.gain.value = 0; s.connect(tone).connect(wind).connect(master)
  }
  update(x: number, speed: number) {
    const c = this.context; if (!c || !this.wind || !this.tone || c.state !== 'running') return
    const fast = Math.min(Math.abs(speed) / 2.2, 1), up = 1 - (x - LOW) / DECADES; this.wind.gain.setTargetAtTime(fast * 0.42, c.currentTime, 0.12); this.tone.frequency.setTargetAtTime(150 + 900 * up + 300 * fast, c.currentTime, 0.2)
  }
  /** One page turned. */
  step(power: number, speed: number) {
    haptic('tick', 0.6)
    const c = this.context; if (!c || !this.master || c.state !== 'running' || c.currentTime < this.rung) return
    this.rung = c.currentTime + 0.055; const i = Math.round((1 - (power - LOW) / DECADES) * 16), f = 98 * 2 ** (Math.floor(i / 5) + SCALE[i % 5] / 12), t = c.currentTime, loud = 0.30 / (1 + Math.max(speed - 1, 0) * 0.5), long = 1.5 + 1.6 * (1 - i / 16)
    for (const [k, v, l] of [[1, 1, 1], [2.004, 0.34, 0.6], [3.01, 0.12, 0.35], [5.4, 0.05, 0.12]] as const) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0002, t + long * l); o.connect(g).connect(this.master); o.start(t); o.stop(t + long * l + 0.05) }
  }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
