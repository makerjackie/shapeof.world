import type { Live, StepId } from './lab'

function graph(c: AudioContext) {
  const master = c.createGain()
  master.gain.value = 0
  master.connect(c.destination)
  const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
  return { master, buffer }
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
    master.setValueAtTime(0, t)
  }
  /** Sheet metal, foil or a small cell set down. */
  private tap(frequency: number, level: number, length: number, q = 3) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const now = c.currentTime, g = c.createGain(), s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = p.buffer; f.type = 'bandpass'; f.frequency.value = frequency; f.Q.value = q; f.frequency.exponentialRampToValueAtTime(frequency * .6, now + length)
    g.gain.setValueAtTime(.0001, now); g.gain.linearRampToValueAtTime(level, now + .005); g.gain.exponentialRampToValueAtTime(.0001, now + length); s.connect(f).connect(g).connect(p.master); s.start(now, Math.random() * .25); s.stop(now + length + .01); this.hold(s, [s, f, g])
  }
  /** An ion settles in: a soft glass note, lower when it goes home to the cathode. */
  private note(frequency: number, level: number) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const now = c.currentTime, g = c.createGain(), o = c.createOscillator(); o.frequency.value = frequency; g.gain.setValueAtTime(.0001, now); g.gain.linearRampToValueAtTime(level, now + .006); g.gain.exponentialRampToValueAtTime(.0001, now + .42); o.connect(g).connect(p.master); o.start(now); o.stop(now + .45); this.hold(o, [o, g])
  }
  private hold(s: AudioScheduledSourceNode, nodes: AudioNode[]) { this.playing.add(s); s.onended = () => { this.playing.delete(s); nodes.forEach(n => n.disconnect()) } }

  update(l: Live, arrived: number) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const t = c.currentTime
    if (this.before && this.before !== l.step) {
      const contact: Partial<Record<StepId, [number, number, number, number?]>> = {
        open: [300, .6, .5, 1.4], module: [520, .82, .24], cell: [1500, .85, .13, 8],
        roll: [3600, .18, .7, .8], layers: [900, .62, .3], home: [1900, .53, .2],
      }
      this.tap(...(contact[l.step] ?? [760, .74, .12]))
    }
    if (arrived && t - this.lastIon > .09) { const scale = [523, 587, 659, 784, 880]; this.note(scale[Math.floor(Math.random() * 5)] * (l.way > 0 && l.step === 'move' ? 1 : 2), .07); this.lastIon = t }
    this.before = l.step
  }
  dispose() { this.closed = true; this.setOn(false); this.parts?.master.disconnect(); if (this.context) void this.context.close().catch(() => {}); this.context = undefined; this.parts = undefined }
}
