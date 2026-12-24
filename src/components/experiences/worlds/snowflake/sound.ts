/** Quiet sound made on the spot, no recordings: wind, and a small bell of ice for each minute that a crystal grows. Colder air rings higher. */
export class Air {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private wind: GainNode | null = null
  private band: BiquadFilterNode | null = null
  private on = false
  private closed = false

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
    const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.loopEnd = 5.75; this.band = c.createBiquadFilter(); this.band.type = 'bandpass'; this.band.frequency.value = 420; this.band.Q.value = 0.7; this.wind = c.createGain(); this.wind.gain.value = 0; s.connect(this.band).connect(this.wind).connect(master); s.start()
  }
  chime(temp: number, wet: number) {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const step = [0, 2, 4, 7, 9][Math.round(-temp) % 5] + 12 * Math.floor(-temp / 12), f = 659.26 * 2 ** (step / 12), now = c.currentTime, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.7; g.connect(p).connect(this.master!)
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.05 + 0.07 * wet, now + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2)
    const tones = [1, 2.756, 5.404].map((k, i) => { const o = c.createOscillator(), v = c.createGain(); o.frequency.value = f * k; v.gain.value = [1, 0.22, 0.06][i]; o.connect(v).connect(g); o.start(now); o.stop(now + 2.3 / (i + 1)); return [o, v] as const })
    tones[0][0].addEventListener('ended', () => { tones.flat().forEach(n => n.disconnect()); g.disconnect(); p.disconnect() })
  }
  update(strength: number) { const c = this.context; if (!c || !this.wind || !this.band) return; const t = c.currentTime; this.wind.gain.setTargetAtTime(strength * (0.2 + 0.09 * Math.sin(t * 0.23) + 0.05 * Math.sin(t * 0.61)), t, 0.6); this.band.frequency.setTargetAtTime(360 + 150 * Math.sin(t * 0.17) + 60 * Math.sin(t * 0.47), t, 0.6) }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
