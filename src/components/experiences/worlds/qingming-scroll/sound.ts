import { isWorldAudioMuted } from '~/lib/world-playback'
import { RIVER } from './land'
import type { World } from './world'

/** Water, a crowd too far off to make out, birds by day and crickets by night. Everything is made here; nothing is recorded. */
export class Ambience {
  private c: AudioContext | null = null; private out: GainNode | null = null; private water: GainNode | null = null; private murmur: GainNode | null = null; private noise: AudioBuffer | null = null; private next = 0; on = false
  toggle(): boolean {
    this.on = !this.on
    if (this.on && !this.c) {
      const c = this.c = new AudioContext(), n = c.createBuffer(1, c.sampleRate * 5, c.sampleRate), d = n.getChannelData(0); let brown = 0; for (let i = 0; i < d.length; i++) { brown = (brown + (Math.random() * 2 - 1) * 0.06) / 1.02; d[i] = brown * 3 } for (let i = 0; i < 4000; i++) { const t = i / 4000; d[i] = d[i]! * t + d[d.length - 4000 + i]! * (1 - t) } this.noise = n
      this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination)
      const bed = (f: number, q: number, wobble: number, depth: number) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), a = c.createGain(); s.buffer = n; s.loop = true; s.loopEnd = 4.9; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; l.frequency.value = wobble; a.gain.value = depth; l.connect(a).connect(b.frequency); s.connect(b).connect(g).connect(this.out!); s.start(); l.start(); return g }
      this.water = bed(520, 0.7, 0.23, 190); this.murmur = bed(340, 2.2, 3.1, 120)
    }
    void this.c?.resume(); return this.on
  }
  /** Called every drawn frame; follows where the listener is and what time it is. */
  frame(w: World | null): void {
    const c = this.c; if (!c || !this.out || !w) return; const t = c.currentTime; this.out.gain.setTargetAtTime(this.on && !isWorldAudioMuted() ? 0.5 : 0, t, 0.3); if (!this.on || c.state !== 'running') return
    const p = w.focus, river = Math.exp(-Math.max(0, RIVER.near(p.x, p.z).d - 12) / 22), high = w.foot ? 1 : 0.55, night = w.look.uNight.value; this.water!.gain.setTargetAtTime(0.5 * river * high, t, 0.5); this.murmur!.gain.setTargetAtTime((p.x < 60 ? 0.55 : 0.14) * high * (1 - night * 0.35), t, 0.5)
    if (t < this.next) return; this.next = t + (night > 0.6 ? 0.9 + Math.random() * 1.6 : 1.8 + Math.random() * 5)
    if (night > 0.6) for (let i = 0; i < 4; i++) this.tone(4300 + Math.random() * 200, 4300, t + i * 0.07, 0.035, 0.012); else { const f = 2300 + Math.random() * 1300, n = 2 + Math.random() * 3 | 0; for (let i = 0; i < n; i++) this.tone(f * (1 + Math.random() * 0.2), f * 0.8, t + i * 0.16, 0.09, 0.02) }
  }
  private tone(from: number, to: number, at: number, long: number, loud: number): void { const c = this.c!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, at + long); o.connect(g).connect(this.out!); o.start(at); o.stop(at + long + 0.02); o.onended = () => g.disconnect() }
  close(): void { void this.c?.close(); this.c = null; this.on = false }
}
