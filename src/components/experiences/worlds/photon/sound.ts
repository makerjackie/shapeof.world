/**
 * Quiet sound made on the spot, no recordings: a small glass tap for each photon, placed left to right as on the screen.
 * When they pour in, the taps run together into something like fine rain.
 */
import { haptic } from '~/lib/app-bridge'
export class Taps {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private rain: GainNode | null = null
  private on = false
  private closed = false
  private next = 0
  private much = 0

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.05 : 0.002) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    // A random field of short drops. The longest note is below 6.2 kHz.
    // Leave both edges at zero, with a long enough loop to avoid short repeats.
    const rate = 24000, seconds = 12.7
    const noise = c.createBuffer(2, Math.round(rate * seconds), rate)
    for (let ch = 0; ch < 2; ch++) {
      const d = noise.getChannelData(ch)
      for (let n = 0; n < 1733 * seconds; n++) {
        const at = Math.floor(Math.random() * (d.length - 200))
        const k = (Math.random() ** 3) * .5, f = .6 + Math.random()
        for (let i = 1; i < 150; i++) d[at + i] += Math.sin(i * f) * Math.exp(-i / 18) * k
      }
    }
    const s = c.createBufferSource(); s.buffer = noise; s.loop = true; const high = c.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 1700; this.rain = c.createGain(); this.rain.gain.value = 0; s.connect(high).connect(this.rain).connect(master); s.start()
  }
  /** `x` runs from −1 to 1 across the screen. */
  land(count: number, x: number) {
    if (count === 1) haptic('tick', 0.5)
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    this.much += count; const now = c.currentTime; if (now < this.next) return
    this.next = now + 0.045; const pitch = 1174.66 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, Math.floor(Math.abs(x) * 7))] / 12) * (1 + (Math.random() - 0.5) * 0.006), loud = 0.28 / (1 + this.much * 0.16)
    const g = c.createGain(), p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x * 0.9)); g.connect(p).connect(this.master!)
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(loud, now + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
    const tones = [1, 2.76, 5.4].map((k, i) => { const o = c.createOscillator(), v = c.createGain(); o.frequency.value = pitch * k; v.gain.value = [1, 0.28, 0.09][i]; o.connect(v).connect(g); o.start(now); o.stop(now + 0.95 / (i + 1)); return [o, v] })
    tones[0][0].addEventListener('ended', () => { tones.flat().forEach(n => n.disconnect()); g.disconnect(); p.disconnect() })
  }
  update(delta: number) {
    const c = this.context; if (!c || !this.rain) return
    const rate = this.much / Math.max(delta, 0.001); this.much = 0; this.rain.gain.setTargetAtTime(this.on ? Math.min(0.3, Math.log10(1 + rate / 60) * 0.12) : 0, c.currentTime, 0.12)
  }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
