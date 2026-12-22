import { isWorldAudioMuted } from '~/lib/world-playback'

/** The two sounds of a beat, made from falling low tones; nothing is recorded. */
export class Thump {
  private context: AudioContext | null = null
  on = false
  toggle(): boolean { this.on = !this.on; if (this.on) { this.context ??= new AudioContext(); void this.context.resume() } return this.on }
  play(first: boolean) {
    const c = this.context; if (!this.on || !c || c.state !== 'running' || isWorldAudioMuted()) return
    const now = c.currentTime, long = first ? .15 : .1, out = c.createGain(); out.connect(c.destination); out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(first ? .75 : .5, now + .012); out.gain.exponentialRampToValueAtTime(.001, now + long)
    // The second partial is what a phone's small speaker can still play.
    for (const [ratio, share] of [[1, 1], [2.7, .3]] as const) { const o = c.createOscillator(), g = c.createGain(), high = (first ? 74 : 104) * ratio; o.frequency.setValueAtTime(high, now); o.frequency.exponentialRampToValueAtTime(high * .55, now + long); g.gain.value = share; o.connect(g).connect(out); o.start(now); o.stop(now + long + .02) }
  }
  close() { void this.context?.close(); this.context = null; this.on = false }
}
