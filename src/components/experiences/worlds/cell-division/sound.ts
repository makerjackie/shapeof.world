/** The ropes are strings, so a hook that is caught gives a note: long chromosomes sound low, short ones high. Made on the spot, no recordings. */
import { haptic } from '~/lib/app-bridge'
export class Harp {
  private context: AudioContext | null = null; private master: GainNode | null = null; on = false
  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() { if (typeof window === 'undefined' || !window.AudioContext) return; if (!this.context) { const c = this.context = new window.AudioContext(); this.master = c.createGain(); this.master.gain.value = 0.32; this.master.connect(c.destination) } void this.context.resume().catch(() => {}); this.on = true }
  /** `kind` 0 is the longest chromosome, 22 the shortest. */
  pluck(kind: number, strength = 1, wait = 0) {
    if (!wait) haptic(strength > 0.8 ? 'tap' : 'tick', strength)
    const c = this.context; if (!c || !this.master || !this.on || c.state !== 'running') return
    const scale = [0, 2, 4, 7, 9], step = scale[kind % 5] + 12 * Math.floor(kind / 5), f = 130.8 * 2 ** (step / 12), at = c.currentTime + wait, out = c.createGain(), low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.setValueAtTime(f * 9, at); low.frequency.exponentialRampToValueAtTime(f * 1.6, at + 0.9); low.connect(out).connect(this.master)
    out.gain.setValueAtTime(0.0001, at); out.gain.exponentialRampToValueAtTime(0.34 * strength, at + 0.006); out.gain.exponentialRampToValueAtTime(0.0001, at + 2.1)
    const parts = [1, 2.003, 3.01].map((k, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f * k; g.gain.value = [1, 0.32, 0.12][i]; o.connect(g).connect(low); o.start(at); o.stop(at + 2.2); return [o, g] as const })
    parts[0][0].addEventListener('ended', () => { parts.flat().forEach(n => n.disconnect()); low.disconnect(); out.disconnect() })
  }
  /** All of them at once, from the lowest to the highest. */
  chord() { for (let i = 0; i < 10; i++) this.pluck(i * 2, 0.5, i * 0.035) }
  dispose() { if (this.context) void this.context.close().catch(() => {}); this.context = null; this.on = false }
}
