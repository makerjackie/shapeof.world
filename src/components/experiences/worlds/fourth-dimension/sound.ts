/**
 * Sounds made on the spot, no recordings: a still room, and a glass tone that swells with whatever part of the shape is here.
 */
import { haptic } from '~/lib/app-bridge'
export type Mood = { /** 0 to 1: how much of the shape is in our space. */ here: number; /** 0 to 1, low to high. */ pitch: number; night: number }
const NOTES = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25] as const

export class RoomSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private air: GainNode | null = null
  private glass: GainNode | null = null
  private voices: { o: OscillatorNode; k: number }[] = []
  private noise: AudioBuffer | null = null
  private on = false
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { this.on = on; if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.context.currentTime, on ? 0.9 : 0.1) }
  private build(c: AudioContext) {
    this.context = c; const master = this.master = c.createGain(); master.gain.value = 0; master.connect(c.destination)
    const gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }
    const n = this.noise = c.createBuffer(1, c.sampleRate * 5, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.1; d[i] = b }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k) }
    const s = c.createBufferSource(); s.buffer = n; s.loop = true; const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 420; this.air = gain(0.10, master); s.connect(low).connect(this.air); s.start()
    // A small echo makes it a room.
    const wet = gain(0.32, master), delay = c.createDelay(1), back = gain(0.42, delay), soft = c.createBiquadFilter(); delay.delayTime.value = 0.19; soft.type = 'lowpass'; soft.frequency.value = 1800; delay.connect(soft); soft.connect(back); soft.connect(wet)
    this.glass = gain(0, master); this.glass.connect(delay)
    for (const [k, v] of [[1, 0.5], [2.003, 0.22], [2.98, 0.11], [5.41, 0.035]] as const) { const o = c.createOscillator(), g = gain(v, this.glass), l = c.createOscillator(), lg = gain(v * 0.3, g.gain as unknown as AudioNode); o.frequency.value = 220 * k; l.frequency.value = 0.13 + k * 0.07; l.connect(lg); l.start(); o.connect(g); o.start(); this.voices.push({ o, k }) }
  }
  update({ here, pitch, night }: Mood) {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const note = NOTES[Math.min(NOTES.length - 1, Math.floor(Math.min(0.999, Math.max(0, pitch)) * NOTES.length))], now = c.currentTime
    this.glass?.gain.setTargetAtTime(0.16 * Math.min(1, here), now, 0.25); this.air?.gain.setTargetAtTime(0.10 - night * 0.05, now, 0.8); for (const v of this.voices) v.o.frequency.setTargetAtTime(note * v.k, now, 0.16)
  }
  private blip(make: (c: AudioContext, out: GainNode, now: number) => number) { const c = this.context; if (!c || !this.on || !this.master || c.state !== 'running') return; const g = c.createGain(); g.connect(this.master); const long = make(c, g, c.currentTime); setTimeout(() => g.disconnect(), long * 1000 + 200) }
  /** Bumping into the wall: a dull knock on steel, a dry tap on paper. */
  knock(steel: boolean) { haptic(steel ? 'thud' : 'tap', 0.8); this.blip((c, out, now) => { for (const [f, v, t] of steel ? [[118, 0.5, 0.22], [287, 0.22, 0.3], [611, 0.08, 0.35]] : [[240, 0.22, 0.05], [900, 0.06, 0.03]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + t); o.connect(g).connect(out); o.start(now); o.stop(now + t) } return 0.4 }) }
  quack() { this.blip((c, out, now) => { for (const at of [0, 0.17]) { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), t = now + at; o.type = 'sawtooth'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(205, t + 0.13); f.type = 'bandpass'; f.Q.value = 3.2; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(820, t + 0.13); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.4, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 0.17) } return 0.5 }) }
  /** Leaving or coming back along the extra direction. */
  slip(out: boolean) { this.blip((c, to, now) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(out ? 330 : 880, now); o.frequency.exponentialRampToValueAtTime(out ? 990 : 392, now + 0.35); g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.10, now + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42); o.connect(g).connect(to); o.start(now); o.stop(now + 0.45); return 0.5 }) }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null; this.master = null }
}
