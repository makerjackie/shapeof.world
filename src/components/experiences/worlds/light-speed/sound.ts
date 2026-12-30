/**
 * Quiet sound made on the spot, no recordings: air through the cabin, the engine far behind, a slow chord, two ticking clocks.
 * Earth's clock ticks as many times as it should, until the ticks run together into a hum.
 */
import { haptic } from '~/lib/app-bridge'
export type Mood = { /** Inside the ship. */ aboard: boolean; push: number; /** The engine is on, 0 to 1. */ thrust: number; /** The Big Bang's glow ahead, 0 to 1. */ ember: number }
const CHORD = [55, 82.41, 110, 164.81, 246.94] as const

export class CabinSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private parts: Partial<Record<'air' | 'engine' | 'chord' | 'glow' | 'ticks' | 'whirr', GainNode>> = {}
  private whirr: OscillatorNode | null = null
  private noise: AudioBuffer | null = null
  private on = false
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.9 : 0.12) }

  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    const long = c.sampleRate * 6, tail = Math.floor(c.sampleRate * 0.6), noise = this.noise = c.createBuffer(2, long, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = noise.getChannelData(ch); let b = 0
      const raw = Float32Array.from({ length: long + tail }, () => { b = b * 0.97 + (Math.random() * 2 - 1) * 0.15; return b })
      // Joined end to end without a click.
      for (let i = 0; i < long; i++) { const k = i < tail ? i / tail : 1; d[i] = raw[i] * Math.sqrt(k) + (i < tail ? raw[long + i] * Math.sqrt(1 - k) : 0) }
    }
    const gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g }, filter = (type: BiquadFilterType, at: number, q = 0.7) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = at; f.Q.value = q; return f }
    const loop = (rate: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 5); return s }
    const sway = (speed: number, depth: number, target: AudioParam) => { const o = c.createOscillator(), g = gain(depth); o.frequency.value = speed; o.connect(g).connect(target); o.start() }
    const part = (name: keyof CabinSound['parts']) => { const g = this.parts[name] = gain(); g.connect(master); return g }
    loop(1).connect(filter('bandpass', 420, 0.5)).connect(part('air'))
    const low = filter('lowpass', 95, 1.2); loop(0.45).connect(low); low.connect(part('engine')); sway(0.13, 14, low.frequency)
    const soft = filter('lowpass', 640), chord = part('chord'); soft.connect(chord); sway(0.031, 200, soft.frequency)
    CHORD.forEach((f, i) => { for (const off of [-4, 5]) { const o = c.createOscillator(), g = gain(0.09 / (1 + i * 0.5)); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = off + i; o.connect(g).connect(soft); o.start(); sway(0.037 + i * 0.011 + off * 0.0009, 0.05 / (1 + i * 0.6), g.gain) } })
    const glow = part('glow'); for (const [i, f] of [329.63, 493.88, 659.25, 987.77].entries()) { const o = c.createOscillator(), g = gain(0.035 / (1 + i * 0.4)); o.frequency.value = f; o.connect(g).connect(glow); o.start(); sway(0.05 + i * 0.023, 0.02, g.gain) }
    part('ticks').gain.value = 1
    const whirr = this.whirr = c.createOscillator(), dull = filter('lowpass', 420); whirr.type = 'sawtooth'; whirr.frequency.value = 20; whirr.connect(dull).connect(part('whirr')); whirr.start()
  }

  /** One tick: the ship's clock is the deeper one. */
  tick(which: 'ship' | 'earth', much = 1) {
    if (which === 'ship') haptic('tick', 0.6)
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), now = c.currentTime + 0.01, ship = which === 'ship'
    s.buffer = this.noise; s.playbackRate.value = 3; f.type = 'bandpass'; f.frequency.value = ship ? 1500 : 3100; f.Q.value = 9; p.pan.value = ship ? -0.25 : 0.25
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime((ship ? 0.9 : 0.6) * much, now + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, now + (ship ? 0.07 : 0.035))
    s.connect(f).connect(g).connect(p).connect(this.parts.ticks!); s.start(now, Math.random() * 5, 0.09); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); p.disconnect() }
  }
  /** The lamp goes on: a soft bell. */
  bell() {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const now = c.currentTime + 0.01; for (const [i, f] of [659.25, 987.77, 1975.5].entries()) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.11 / (1 + i), now + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 / (1 + i * 0.6)); o.connect(g).connect(this.master!); o.start(now); o.stop(now + 2.5); o.onended = () => { o.disconnect(); g.disconnect() } }
  }

  update({ aboard, push, thrust, ember }: Mood) {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const now = c.currentTime, to = (name: keyof CabinSound['parts'], v: number, t = 0.6) => this.parts[name]?.gain.setTargetAtTime(v, now, t), rate = Math.cosh(push)
    to('air', aboard ? 0.10 : 0); to('engine', aboard ? 0.25 + 0.9 * thrust : 0.12); to('chord', 0.24 + 0.05 * Math.min(5, push), 1.4); to('glow', ember * 0.9, 0.8)
    to('whirr', aboard && thrust === 0 && rate > 18 ? 0.05 : 0, 0.2); this.whirr?.frequency.setTargetAtTime(Math.min(90, Math.max(18, rate)), now, 0.1)
  }
  dispose() { this.closed = true; this.on = false; void this.context?.close().catch(() => {}); this.context = null }
}
