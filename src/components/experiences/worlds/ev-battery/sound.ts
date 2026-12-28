/** Quiet sounds made on the spot: the air of the clean room, a tap when a part comes loose, a tick when an ion gets home. */
import type { Live, StepId } from './lab'

function noise(c: AudioContext) {
  const buffer = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = buffer.getChannelData(0), blend = Math.round(c.sampleRate * .25)
  for (let i = 0; i < d.length; i++) d[i] = 2 * Math.random() - 1
  for (let i = 0; i < blend; i++) { const t = i / blend; d[i] = d[d.length - blend + i] * (1 - t) + d[i] * t }
  return buffer
}
function graph(c: AudioContext) {
  const gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g }, filter = (type: BiquadFilterType, f: number, q: number) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n }
  const master = gain(), buffer = noise(c), source = c.createBufferSource(); master.connect(c.destination); source.buffer = buffer; source.loop = true; source.loopEnd = buffer.duration - .25
  const air = gain(), wind = gain(), gust = filter('bandpass', 420, 1.1), hum = gain(); source.connect(filter('lowpass', 420, .4)).connect(air).connect(master); source.connect(gust).connect(wind).connect(master); source.start()
  const tones = [1, 2.003, 3.01].map((ratio, i) => { const o = c.createOscillator(), g = gain([.7, .3, .12][i]); o.frequency.value = 74 * ratio; o.connect(g).connect(hum); o.start(); return { o, ratio } }); hum.connect(master)
  return { master, buffer, air, wind, gust, hum, tones }
}

export class Sound {
  private context?: AudioContext
  private parts?: ReturnType<typeof graph>
  private enabled = false
  private closed = false
  private playing = new Set<AudioScheduledSourceNode>()
  private before: StepId | '' = ''
  private lastIon = 0

  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext || document.hidden) return
    try {
      if (!this.context) { this.context = new window.AudioContext(); this.parts = graph(this.context) }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
      this.setOn(true)
    } catch { this.setOn(false) }
  }
  setOn(on: boolean) {
    if (this.enabled === on) return
    this.enabled = on; const master = this.parts?.master.gain; if (!this.context || !master) return
    const t = this.context.currentTime; master.cancelScheduledValues(t)
    if (on) { master.setTargetAtTime(.5, t, .08); return }
    for (const s of this.playing) s.stop(t); this.playing.clear()
    if (document.hidden || this.context.state !== 'running') master.setValueAtTime(0, t); else { master.setTargetAtTime(0, t, .012); master.setValueAtTime(0, t + .1) }
  }
  /** Sheet metal, foil or a small cell set down. */
  private tap(frequency: number, level: number, length: number, q = 3) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const now = c.currentTime, g = c.createGain(), s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = p.buffer; f.type = 'bandpass'; f.frequency.value = frequency; f.Q.value = q; f.frequency.exponentialRampToValueAtTime(frequency * .6, now + length)
    g.gain.setValueAtTime(.0001, now); g.gain.linearRampToValueAtTime(level, now + .005); g.gain.exponentialRampToValueAtTime(.0001, now + length); s.connect(f).connect(g).connect(p.master); s.start(now, Math.random() * 3); s.stop(now + length + .01); this.hold(s, [s, f, g])
  }
  /** An ion settles in: a soft glass note, lower when it goes home to the cathode. */
  private note(frequency: number, level: number) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const now = c.currentTime, g = c.createGain(), o = c.createOscillator(); o.frequency.value = frequency; g.gain.setValueAtTime(.0001, now); g.gain.linearRampToValueAtTime(level, now + .006); g.gain.exponentialRampToValueAtTime(.0001, now + .42); o.connect(g).connect(p.master); o.start(now); o.stop(now + .45); this.hold(o, [o, g])
  }
  private hold(s: AudioScheduledSourceNode, nodes: AudioNode[]) { this.playing.add(s); s.onended = () => { this.playing.delete(s); nodes.forEach(n => n.disconnect()) } }

  update(l: Live, arrived: number, busy: number) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const t = c.currentTime, cold = l.step === 'winter' ? Math.max(0, (25 - l.temp) / 45) : 0
    p.air.gain.setTargetAtTime(.05, t, .4); p.wind.gain.setTargetAtTime(cold * (.12 + .06 * Math.sin(t * .7)), t, .3); p.gust.frequency.setTargetAtTime(360 + 180 * cold * Math.sin(t * .43), t, .3)
    p.hum.gain.setTargetAtTime(Math.min(.05, busy * .04), t, .2); for (const { o, ratio } of p.tones) o.frequency.setTargetAtTime((66 + 26 * Math.min(1.4, busy)) * ratio, t, .2)
    if (this.before && this.before !== l.step) ({ open: () => this.tap(300, .5, .5, 1.4), module: () => this.tap(520, .34, .24), cell: () => this.tap(1500, .22, .13, 8), roll: () => this.tap(3600, .16, .7, .8), layers: () => this.tap(900, .14, .3), home: () => this.tap(1900, .1, .2) } as Partial<Record<StepId, () => void>>)[l.step]?.() ?? this.tap(760, .12, .12)
    if (arrived && t - this.lastIon > .09) { const scale = [523, 587, 659, 784, 880]; this.note(scale[Math.floor(Math.random() * 5)] * (l.way > 0 && l.step === 'move' ? 1 : 2), .035); this.lastIon = t }
    this.before = l.step
  }
  dispose() { this.closed = true; this.setOn(false); this.parts?.master.disconnect(); if (this.context) void this.context.close().catch(() => {}); this.context = undefined; this.parts = undefined }
}
