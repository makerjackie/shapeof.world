import { haptic } from '~/lib/app-bridge'
import { DECADES, LOW } from './axis'

const SCALE = [0, 2, 4, 7, 9]
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private closed = false
  private rung = 0
  private voices = new Map<OscillatorNode, GainNode>()
  private on = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) {
    this.on = on
    if (!on) this.hush()
    if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.03 : 0.002)
  }
  /** Stop page tones already in flight without a discontinuity at the stop button. */
  hush() {
    if (!this.context) return
    const now = this.context.currentTime
    this.rung = 0
    for (const [osc, envelope] of this.voices) {
      const gain = envelope.gain, value = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(value, now)
      gain.linearRampToValueAtTime(0, now + 0.006)
      osc.stop(now + 0.008)
    }
    this.voices.clear()
  }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; const guard = c.createDynamicsCompressor(); guard.threshold.value = -16; guard.ratio.value = 6; master.connect(guard).connect(c.destination)
  }
  /** One page turned. */
  step(power: number, speed: number) {
    haptic('tick', 0.6)
    const c = this.context; if (!this.on || !c || !this.master || c.state !== 'running' || c.currentTime < this.rung) return
    this.rung = c.currentTime + 0.055; const i = Math.round((1 - (power - LOW) / DECADES) * 16), f = 98 * 2 ** (Math.floor(i / 5) + SCALE[i % 5] / 12), t = c.currentTime, loud = 0.30 / (1 + Math.max(speed - 1, 0) * 0.5), long = 1.5 + 1.6 * (1 - i / 16)
    for (const [k, v, l] of [[1, 1, 1], [2.004, 0.34, 0.6], [3.01, 0.12, 0.35], [5.4, 0.05, 0.12]] as const) {
      const o = c.createOscillator(), g = c.createGain()
      this.voices.set(o, g)
      o.onended = () => { this.voices.delete(o); o.disconnect(); g.disconnect() }
      o.type = 'sine'
      o.frequency.value = f * k
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(loud * v, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0002, t + long * l)
      o.connect(g).connect(this.master)
      o.start(t)
      o.stop(t + long * l + 0.05)
    }
  }
  dispose() { this.hush(); this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
