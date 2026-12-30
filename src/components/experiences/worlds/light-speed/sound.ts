import { haptic } from '~/lib/app-bridge'
import { SceneAudio } from '~/lib/ambient-audio'

export class CabinSound extends SceneAudio {
  private noise?: AudioBuffer

  /** One tick: the ship's clock is the deeper one. */
  tick(which: 'ship' | 'earth', much = 1) {
    if (which === 'ship') haptic('tick', 0.6)
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), now = c.currentTime + 0.01, ship = which === 'ship'
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate / 8, c.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = ship ? 1500 : 3100; f.Q.value = 9; p.pan.value = ship ? -0.25 : 0.25
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime((ship ? 6.85 : 5.35) * much, now + 0.004); g.gain.exponentialRampToValueAtTime(1.95 * much, now + .026); g.gain.exponentialRampToValueAtTime(0.0001, now + (ship ? 0.07 : 0.035))
    s.connect(f).connect(g).connect(p).connect(this.master!); s.start(now, Math.random() * .03, .09); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); p.disconnect() }
  }
  /** The lamp goes on: a soft bell. */
  bell() {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const now = c.currentTime + 0.01; for (const [i, f] of [659.25, 987.77, 1975.5].entries()) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.28 / (1 + i), now + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 / (1 + i * 0.6)); o.connect(g).connect(this.master!); o.start(now); o.stop(now + 2.5); o.onended = () => { o.disconnect(); g.disconnect() } }
  }
}
