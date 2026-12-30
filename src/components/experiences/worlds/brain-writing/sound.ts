/** What an electrode sounds like through a loudspeaker: every spike a dry little pop. Made on the spot, no recordings. */
import type { Mind } from './mind'
import { ELECTRODES } from './mind'

export class Ear {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private pops: AudioBuffer[] = []
  private on = false
  private closed = false
  /** Electrodes that are played aloud, with their loudness and place between left and right. All 192 at once would be plain hiss. */
  private aloud = new Map<number, { loud: number; pan: number }>()
  private pans: StereoPannerNode[] = []

  constructor(mind: Mind) {
    // The ones that follow the pen most clearly.
    const T = mind.tune, lead = Array.from({ length: ELECTRODES }, (_, e) => [Math.hypot(T[ELECTRODES + e], T[ELECTRODES * 2 + e]) * (mind.rate[e] > 0.05 ? 1 : 0), e] as const).sort((a, b) => b[0] - a[0])
    lead.slice(0, 7).forEach(([, e], i) => this.aloud.set(e, { loud: 0.5 / (1 + i * 0.25), pan: ((i * 0.37) % 1) * 1.2 - 0.6 }))
  }
  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) {
    this.on = on
    if (!this.context || !this.master) return
    const now = this.context.currentTime
    this.master.gain.cancelScheduledValues(now)
    if (on) this.master.gain.setTargetAtTime(.33, now, .15)
    else this.master.gain.setValueAtTime(0, now)
  }
  private build(c: AudioContext) {
    this.context = c
    const master = this.master = c.createGain()
    master.gain.value = 0
    const low = c.createBiquadFilter(), tight = c.createDynamicsCompressor(), dc = c.createBiquadFilter()
    low.type = 'lowpass'; low.frequency.value = 5200
    tight.threshold.value = -16; tight.ratio.value = 5
    // A dense run of asymmetric spikes builds up a DC component.
    dc.type = 'highpass'; dc.frequency.value = 60
    master.connect(low).connect(tight).connect(dc).connect(c.destination)
    for (let i = 0; i < 7; i++) { const p = c.createStereoPanner(); p.pan.value = (i / 6) * 1.3 - 0.65; p.connect(master); this.pans.push(p) }
    // A spike lasts about a millisecond: a sharp dip and a slower hump. The paper cone of the loudspeaker rings on for a few more.
    for (let k = 0; k < 6; k++) {
      const rate = c.sampleRate, n = Math.floor(rate * 0.022), b = c.createBuffer(1, n, rate), d = b.getChannelData(0), wide = 0.00022 * (1 + k * 0.16), cone = 210 + k * 46
      for (let i = 0; i < n; i++) { const t = i / rate, a = (t - 0.0006) / wide, h = (t - 0.0014 - k * 0.0001) / (wide * 2.6); d[i] = -Math.exp(-a * a) + 0.46 * Math.exp(-h * h) + 0.34 * Math.exp(-t / 0.0042) * Math.sin(2 * Math.PI * cone * t) }
      for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / 6, (n - 1 - i) / 24)
      this.pops.push(b)
    }
  }
  /** Spikes counted over the last `seconds` of the page's own time. */
  hear(counts: Uint8Array, seconds: number, solo = -1) {
    if (!this.on || !this.context) return; if (solo >= 0) { for (let k = 0; k < counts[solo]; k++) this.pop(0.95, 0, Math.random() * seconds, k % 3); return }
    for (const [e, { loud, pan }] of this.aloud) for (let k = 0; k < Math.min(3, counts[e]); k++) this.pop(loud, pan, Math.random() * seconds, e % 6)
  }
  pop(loud: number, pan = 0, later = 0, kind = 2) {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const s = c.createBufferSource(), g = c.createGain(), at = c.currentTime + later + 0.004; s.buffer = this.pops[kind]; s.playbackRate.value = 0.94 + Math.random() * 0.12; g.gain.value = loud * (0.82 + Math.random() * 0.3); s.connect(g).connect(this.pans[Math.round(((pan + 0.65) / 1.3) * 6)] ?? this.pans[3]); s.start(at); s.addEventListener('ended', () => { s.disconnect(); g.disconnect() })
  }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
