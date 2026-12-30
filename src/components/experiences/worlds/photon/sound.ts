/**
 * Quiet sound made on the spot, no recordings: a small glass tap for each photon, placed left to right as on the screen.
 * When they pour in, the taps run together into something like fine rain. Under it, a low room tone.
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
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.6 : 0.1) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    const noise = c.createBuffer(2, c.sampleRate * 3, c.sampleRate)
    // Rain is many separate drops, not a hiss.
    for (let ch = 0; ch < 2; ch++) { const d = noise.getChannelData(ch); for (let n = 0; n < 5200; n++) { const at = Math.floor(Math.random() * (d.length - 400)), k = (Math.random() ** 3) * 0.5, f = 0.3 + Math.random() * 0.5; for (let i = 0; i < 300; i++) d[at + i] += Math.sin(i * f) * Math.exp(-i / 36) * k } }
    const s = c.createBufferSource(); s.buffer = noise; s.loop = true; const high = c.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 1700; this.rain = c.createGain(); this.rain.gain.value = 0; s.connect(high).connect(this.rain).connect(master); s.start()
    const room = c.createGain(); room.gain.value = 0.05; room.connect(master)
    for (const [f, g] of [[55, 0.5], [82.41, 0.3], [110.4, 0.2], [164.6, 0.08]]) { const o = c.createOscillator(), v = c.createGain(); o.frequency.value = f; v.gain.value = g; o.connect(v).connect(room); o.start() }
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
