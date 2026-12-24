/** Quiet sound made on the spot, no recordings: wind that grows with speed, and the hum of engines far away or close by. */
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private wind: GainNode | null = null
  private band: BiquadFilterNode | null = null
  private roar: GainNode | null = null
  private low: BiquadFilterNode | null = null
  private whine: GainNode | null = null
  private tones: OscillatorNode[] = []
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.9 : 0.1) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    const noise = c.createBuffer(2, c.sampleRate * 6, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); let low = 0; for (let k = 0; k < d.length; k++) { low += (Math.random() * 2 - 1 - low) * 0.09; d[k] = low * 2.2 } const n = c.sampleRate >> 2; for (let k = 0; k < n; k++) { const f = k / n; d[k] = d[k] * f + d[d.length - n + k] * (1 - f) } }
    const source = () => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.loopEnd = 5.75; s.start(0, Math.random() * 5); return s }
    const gain = () => { const g = c.createGain(); g.gain.value = 0; g.connect(master); return g }, filter = (type: BiquadFilterType, f: number, q: number) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
    this.band = filter('bandpass', 420, 0.7); this.wind = gain(); source().connect(this.band).connect(this.wind)
    this.low = filter('lowpass', 130, 0.4); this.roar = gain(); source().connect(this.low).connect(this.roar)
    this.whine = gain(); const soft = filter('lowpass', 900, 0.3); soft.connect(this.whine)
    this.tones = [1, 1.503, 2.01].map((k, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 168 * k; g.gain.value = [0.5, 0.28, 0.16][i]; o.connect(g).connect(soft); o.start(); return o })
  }
  /** All from 0 to 1: how hard the wind blows, how torn it is, how loud the engines are and how fast they turn. */
  update({ wind, torn, engine, turning }: { wind: number; torn: number; engine: number; turning: number }) {
    const c = this.context; if (!c || !this.wind || !this.band || !this.roar || !this.low || !this.whine || c.state !== 'running') return
    const t = c.currentTime, gust = 1 + 0.18 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 1.9) + torn * 0.45 * Math.sin(t * 23) * Math.sin(t * 5.3)
    this.wind.gain.setTargetAtTime(wind * 0.34 * gust, t, 0.08); this.band.frequency.setTargetAtTime(240 + 620 * wind + 120 * Math.sin(t * 0.31) - 170 * torn, t, 0.2)
    this.roar.gain.setTargetAtTime(engine * 0.75, t, 0.35); this.low.frequency.setTargetAtTime(80 + 170 * turning, t, 0.4); this.whine.gain.setTargetAtTime(engine * 0.022, t, 0.4)
    this.tones.forEach((o, k) => o.frequency.setTargetAtTime((120 + 150 * turning) * [1, 1.503, 2.01][k], t, 0.4))
  }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
