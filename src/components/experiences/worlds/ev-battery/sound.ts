/** Quiet sound made on the spot, no recordings: cold wind, warm air from the vents, the hum of the motor or the charger, and a soft note for each ion that gets home. */
export type Mood = { cold: number; wind: number; fan: number; /** Current, 0 to 1. */ work: number; charging: boolean; inside: number }
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private parts: { wind: GainNode; band: BiquadFilterNode; fan: GainNode; hum: GainNode; low: BiquadFilterNode; tones: OscillatorNode[] } | null = null
  private on = false
  private closed = false
  private last = 0

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.9 : 0.1) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    const noise = c.createBuffer(2, c.sampleRate * 6, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); let low = 0; for (let k = 0; k < d.length; k++) { low += (Math.random() * 2 - 1 - low) * 0.06; d[k] = low * 2.4 } const n = c.sampleRate >> 2; for (let k = 0; k < n; k++) { const f = k / n; d[k] = d[k] * f + d[d.length - n + k] * (1 - f) } }
    const source = c.createBufferSource(); source.buffer = noise; source.loop = true; source.loopEnd = 5.75
    const quiet = () => { const g = c.createGain(); g.gain.value = 0; return g }, filter = (type: BiquadFilterType, frequency: number, q: number) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; return f }
    const band = filter('bandpass', 420, 0.9), wind = quiet(), warm = filter('lowpass', 520, 0.3), fan = quiet(), low = filter('lowpass', 420, 0.7), hum = quiet()
    source.connect(band).connect(wind).connect(master); source.connect(warm).connect(fan).connect(master); source.start()
    const tones = [1, 1.004, 2.01, 3.98].map((k, i) => { const o = c.createOscillator(), v = c.createGain(); o.type = i < 2 ? 'sawtooth' : 'sine'; o.frequency.value = 72 * k; v.gain.value = [0.5, 0.4, 0.4, 0.16][i]; o.connect(v).connect(low); o.start(); return o }); low.connect(hum).connect(master)
    this.parts = { wind, band, fan, hum, low, tones }
  }
  update(m: Mood) {
    const c = this.context, p = this.parts; if (!c || !p) return; const t = c.currentTime, gust = 0.5 + 0.3 * Math.sin(t * 0.23) + 0.2 * Math.sin(t * 0.61)
    p.wind.gain.setTargetAtTime(m.wind * (0.05 + 0.42 * m.cold * gust), t, 0.5); p.band.frequency.setTargetAtTime(330 + 260 * m.cold * gust + 40 * Math.sin(t * 0.47), t, 0.5); p.fan.gain.setTargetAtTime(m.fan * 0.16, t, 0.5)
    p.hum.gain.setTargetAtTime(m.inside * (0.012 + 0.075 * m.work), t, 0.15); p.low.frequency.setTargetAtTime(260 + 900 * m.work, t, 0.15); const f = m.charging ? 100 : 58 + 120 * m.work; p.tones.forEach((o, i) => o.frequency.setTargetAtTime(f * [1, 1.004, 2.01, 3.98][i], t, 0.2))
  }
  /** An ion slips into its place; warm ones ring brighter. */
  home(warmth: number, dull = false) {
    const c = this.context; if (!c || !this.on || !this.master || c.state !== 'running' || c.currentTime - this.last < 0.07) return
    const now = this.last = c.currentTime, g = c.createGain(), pan = c.createStereoPanner(), o = c.createOscillator(), step = [0, 2, 4, 7, 9, 12, 14][Math.floor(Math.random() * 7)] - (dull ? 24 : 12 * (1 - Math.round(warmth))); o.type = dull ? 'triangle' : 'sine'; o.frequency.value = 523.25 * 2 ** (step / 12); pan.pan.value = (Math.random() - 0.5) * 0.8
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(dull ? 0.05 : 0.022 + 0.02 * warmth, now + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, now + (dull ? 0.35 : 0.9)); o.connect(g).connect(pan).connect(this.master); o.start(now); o.stop(now + 1); o.addEventListener('ended', () => { o.disconnect(); g.disconnect(); pan.disconnect() })
  }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null; this.parts = null }
}
