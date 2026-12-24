/**
 * Quiet sound made on the spot, no recordings: wind over snow, small waves on stones, a slow chord.
 * The lights themselves are silent here, as they nearly always are. Higher up the air thins out and so does the wind.
 */
const CHORD = [65.41, 98, 146.83, 196, 246.94, 329.63] as const
export type Mood = { /** Kilometres above the shore; null in the views from far away. */ height: number | null; sea: boolean; /** How strong the lights are, 0 to 1. */ glow: number }

export class ShoreSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private parts: Partial<Record<'wind' | 'gust' | 'lap' | 'chord' | 'high', GainNode>> = {}
  private tone: BiquadFilterNode | null = null
  private noise: AudioBuffer | null = null
  private next = 0
  private on = false
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.context.currentTime, on ? 1.1 : 0.12) }

  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    const long = c.sampleRate * 7, noise = this.noise = c.createBuffer(2, long, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = noise.getChannelData(ch), tail = Math.floor(c.sampleRate * 0.6); let b = 0
      const raw = Float32Array.from({ length: long + tail }, () => { b = b * 0.965 + (Math.random() * 2 - 1) * 0.17; return b })
      // Joined end to end without a click.
      for (let i = 0; i < long; i++) { const k = i < tail ? i / tail : 1; d[i] = raw[i] * Math.sqrt(k) + (i < tail ? raw[long + i] * Math.sqrt(1 - k) : 0) }
    }
    const gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g }, filter = (type: BiquadFilterType, at: number, q = 0.7) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = at; f.Q.value = q; return f }
    const loop = (rate: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 5); return s }
    const sway = (speed: number, depth: number, target: AudioParam) => { const o = c.createOscillator(), g = gain(depth); o.frequency.value = speed; o.connect(g).connect(target); o.start() }
    const part = (name: keyof ShoreSound['parts']) => { const g = this.parts[name] = gain(); g.connect(master); return g }
    this.tone = filter('bandpass', 330, 0.7); loop(0.7).connect(this.tone).connect(part('wind')); sway(0.061, 110, this.tone.frequency); sway(0.023, 60, this.tone.frequency)
    const whistle = filter('bandpass', 900, 5), breath = gain(0.4); loop(1.1).connect(whistle).connect(breath).connect(part('gust')); sway(0.047, 260, whistle.frequency); sway(0.083, 0.3, breath.gain); sway(0.031, 0.2, breath.gain)
    part('lap')
    const soft = filter('lowpass', 720), chord = part('chord'); soft.connect(chord); sway(0.037, 220, soft.frequency)
    CHORD.forEach((f, i) => { for (const off of [-5, 4]) { const o = c.createOscillator(), g = gain(0.085 / (1 + i * 0.4)); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = off + i; o.connect(g).connect(soft); o.start(); sway(0.041 + i * 0.013 + off * 0.0007, 0.05 / (1 + i * 0.5), g.gain) } })
    const top = filter('highpass', 500), high = part('high'); top.connect(high)
    for (const [i, f] of [587.33, 739.99, 987.77].entries()) { const o = c.createOscillator(), g = gain(0.02); o.frequency.value = f; o.connect(g).connect(top); o.start(); sway(0.07 + i * 0.029, 0.018, g.gain) }
  }

  /** One small wave running up between the stones. */
  private wave(c: AudioContext, much: number) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), now = c.currentTime + 0.05, long = 1.3 + Math.random() * 1.4
    s.buffer = this.noise; s.playbackRate.value = 1.5 + Math.random() * 0.6; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(500, now); f.frequency.linearRampToValueAtTime(1500 + Math.random() * 700, now + long * 0.35); f.frequency.linearRampToValueAtTime(600, now + long)
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(much, now + long * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, now + long); p.pan.value = Math.random() * 1.4 - 0.9
    s.connect(f).connect(g).connect(p).connect(this.parts.lap!); s.start(now, Math.random() * 5, long + 0.1); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); p.disconnect() }
  }

  update({ height, sea, glow }: Mood) {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const now = c.currentTime, air = height === null ? 0 : Math.exp(-height / 9), shore = sea && height !== null ? Math.exp(-height / 0.25) : 0, to = (name: keyof ShoreSound['parts'], v: number, t = 0.7) => this.parts[name]?.gain.setTargetAtTime(v, now, t)
    to('wind', air * (0.30 + 0.35 * (1 - shore) * (height ? 1 : 0))); to('gust', air * 0.05); to('lap', shore); to('chord', 0.26 + 0.22 * (1 - air) + 0.24 * glow, 1.6); to('high', 0.10 + 0.5 * glow + 0.25 * (1 - air), 1.4)
    if (shore > 0.02 && now > this.next) { this.wave(c, 0.12 + Math.random() * 0.2); this.next = now + 1.1 + Math.random() * 2.6 }
  }
  /** For checks. */
  get report() { return { state: this.context?.state ?? 'none', on: this.on, ...Object.fromEntries(Object.entries(this.parts).map(([k, g]) => [k, +g.gain.value.toFixed(3)])) } }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
