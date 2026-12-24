/** Small sounds made on the spot, no recordings: a ringing phone, a knock on glass, glass breaking, parts raining on stone. */
import type { Heard } from './faults'

export class Knocks {
  private c: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null
  private on = false
  private closed = false
  private had: Heard = { ring: false, tap: 0, crack: 0, fall: 0, pull: 0 }
  private nextRing = 0
  private lastTap = 0
  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.c) { const c = this.c = new window.AudioContext(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); const b = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
    void this.c.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.c && this.out) this.out.gain.setTargetAtTime(on ? 0.5 : 0, this.c.currentTime, 0.08) }
  private note(f: number, at: number, long: number, much: number, type: OscillatorType = 'sine') { const c = this.c!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(much, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + long); o.connect(g).connect(this.out!); o.start(at); o.stop(at + long + 0.02); o.onended = () => { o.disconnect(); g.disconnect() } }
  private hiss(at: number, long: number, much: number, freq: number, q: number) { const c = this.c!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(much, at); g.gain.exponentialRampToValueAtTime(0.0001, at + long); s.connect(f).connect(g).connect(this.out!); s.start(at, Math.random() * 0.4, long); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect() } }
  /** Compares what happened on the phone with last time and plays the difference. */
  follow(now: Heard) {
    const was = this.had, c = this.c; this.had = { ...now }; if (!c || !this.on || c.state !== 'running') return; const t = c.currentTime + 0.01
    if (now.ring && t > this.nextRing) { this.nextRing = t + 0.52; [659.25, 830.6, 987.77].forEach((f, i) => this.note(f, t + i * 0.085, 0.42, 0.11)); this.note(152, t, 0.30, 0.10, 'sawtooth') }
    if (now.tap > was.tap && t > this.lastTap + 0.05) { this.lastTap = t; if (now.tap - was.tap >= 3) { this.note(1850, t, 0.10, 0.16); this.hiss(t, 0.05, 0.5, 3200, 2) } else this.note(1200, t, 0.05, 0.03) }
    if (now.crack > was.crack) { this.hiss(t, 0.22, 1.1, 4200, 0.6); for (let i = 0; i < 14; i++) this.note(2400 + Math.random() * 4600, t + 0.02 + Math.random() ** 2 * 0.7, 0.10 + Math.random() * 0.2, 0.05) }
    if (now.fall > was.fall && was.fall === 0 || now.fall > was.fall && Math.random() < 0.3) for (let i = 0; i < 9; i++) this.note(1700 + Math.random() * 3800, t + 0.5 + Math.random() * 1.6, 0.05, 0.035)
    if (now.pull > was.pull) { for (let i = 0; i < 7; i++) this.note(520 * 1.1225 ** (i * 2), t + i * 0.12, 0.5, 0.022) }
  }
  dispose() { this.closed = true; this.on = false; void this.c?.close().catch(() => {}); this.c = null }
}
