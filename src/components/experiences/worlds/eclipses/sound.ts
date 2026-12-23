/**
 * Quiet sound made on the spot, no recordings: sea and wind while there is light, a hush
 * and a slow chord when it goes, near silence in space.
 */
export type Mood = { /** On the ground, in space, or on the Moon. */ where: 'ground' | 'space' | 'moon'; /** Sunlight left, 0 to 1. */ light: number; /** The sea is near. */ sea: boolean; /** How deep in the shadow, 0 to 1. */ deep: number }

const CHORD = [73.42, 110, 146.83, 220, 277.18] as const

export class ShadowSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private wind: GainNode | null = null
  private surf: GainNode | null = null
  private surfTone: BiquadFilterNode | null = null
  private chord: GainNode | null = null
  private air: GainNode | null = null
  private on = false
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {})
    this.setOn(true)
  }

  setOn(on: boolean) {
    this.on = on
    if (this.context && this.master) this.master.gain.setTargetAtTime(on ? .5 : 0, this.context.currentTime, on ? .9 : .12)
  }

  private build(c: AudioContext) {
    this.context = c
    const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    // Six seconds of soft noise, joined end to end, feed both wind and surf.
    const long = c.sampleRate * 6, noise = c.createBuffer(2, long, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = noise.getChannelData(ch), tail = Math.floor(c.sampleRate * .5); let b = 0
      const raw = Float32Array.from({ length: long + tail }, () => { b = b * .97 + (Math.random() * 2 - 1) * .16; return b })
      for (let i = 0; i < long; i++) { const k = i < tail ? i / tail : 1; d[i] = raw[i] * Math.sqrt(k) + (i < tail ? raw[long + i] * Math.sqrt(1 - k) : 0) }
    }
    const loop = (rate: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(); return s }
    const gain = (value = 0) => { const g = c.createGain(); g.gain.value = value; return g }
    const filter = (type: BiquadFilterType, at: number, q = .7) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = at; f.Q.value = q; return f }
    const sway = (speed: number, depth: number, target: AudioParam) => { const o = c.createOscillator(), g = gain(depth); o.frequency.value = speed; o.connect(g).connect(target); o.start() }
    const windTone = filter('bandpass', 420, .8); this.wind = gain(); loop(.8).connect(windTone).connect(this.wind).connect(master); sway(.07, 160, windTone.frequency)
    // Waves: three swells of different length, so they never fall into step.
    this.surfTone = filter('lowpass', 1500); const wash = gain(.5); this.surf = gain()
    loop(1.25).connect(this.surfTone).connect(wash).connect(this.surf).connect(master)
    sway(.11, .22, wash.gain); sway(.073, .16, wash.gain); sway(.19, .08, wash.gain)
    this.chord = gain(); const soft = filter('lowpass', 900); this.chord.connect(soft).connect(master)
    CHORD.forEach((f, i) => { for (const off of [-.6, .7]) { const o = c.createOscillator(), g = gain(.10 / (1 + i * .45)); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = off * 6; o.connect(g).connect(this.chord!); o.start(); sway(.05 + i * .017 + off * .006, .03, g.gain) } })
    this.air = gain(); const deep = filter('lowpass', 130); loop(.45).connect(deep).connect(this.air).connect(master)
  }

  update({ where, light, sea, deep }: Mood) {
    const c = this.context
    if (!c || !this.on) return
    const now = c.currentTime, ground = where === 'ground' ? 1 : 0, to = (g: GainNode | null, v: number, t = .6) => g?.gain.setTargetAtTime(v, now, t)
    to(this.wind, ground * (sea ? .10 : .20) * (1 - .35 * deep)); to(this.surf, ground * (sea ? .55 : 0) * (.55 + .45 * Math.sqrt(light)))
    this.surfTone?.frequency.setTargetAtTime(700 + 1100 * Math.sqrt(light), now, .8)
    to(this.chord, where === 'ground' ? deep * .42 : where === 'moon' ? .10 + .30 * deep : .13, 1.4); to(this.air, ground ? .12 * deep : .5)
  }

  /** One bell, when the last bead goes out or the first comes back. */
  bell(high: boolean) {
    const c = this.context
    if (!c || !this.master || !this.on || c.state !== 'running') return
    const now = c.currentTime
    ;[1, 2.01, 2.99, 4.2].forEach((k, i) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = (high ? 587.33 : 440) * k
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.10 / (1 + i * 1.6), now + .015); g.gain.exponentialRampToValueAtTime(.0001, now + 4.5 / (1 + i * .7))
      o.connect(g).connect(this.master!); o.start(now); o.stop(now + 4.6); o.onended = () => { o.disconnect(); g.disconnect() }
    })
  }

  /** For checks. */
  get report() { return { state: this.context?.state ?? 'none', on: this.on, wind: this.wind?.gain.value, surf: this.surf?.gain.value, chord: this.chord?.gain.value } }

  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
