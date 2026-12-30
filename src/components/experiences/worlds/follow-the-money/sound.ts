import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'

/** Scissors through paper, a strip in the air, a hand closing. All made from filtered noise; no recordings. */
export class PaperSound {
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private last = 0

  play(cue: 'snip' | 'fly' | 'take' | 'back') {
    if (cue === 'snip' || cue === 'take') haptic(cue === 'snip' ? 'tick' : 'tap', .7)
    if (document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted()) return
    try {
      const context = (this.context ??= new AudioContext())
      if (context.state !== 'running') { void context.resume().catch(() => {}); if (cue !== 'snip') return }
      const now = context.currentTime
      if (now - this.last < .045) return
      this.last = now
      if (!this.noise) {
        this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      const burst = (at: number, length: number, from: number, to: number, q: number, volume: number) => {
        const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain()
        source.buffer = this.noise; source.loop = true; filter.type = 'bandpass'; filter.Q.value = q
        filter.frequency.setValueAtTime(from, at); filter.frequency.exponentialRampToValueAtTime(to, at + length)
        gain.gain.setValueAtTime(.0001, at); gain.gain.exponentialRampToValueAtTime(volume, at + length * .25); gain.gain.exponentialRampToValueAtTime(.0001, at + length)
        source.connect(filter).connect(gain).connect(context.destination); source.start(at, Math.random() * .6); source.stop(at + length + .02)
        source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
      }
      if (cue === 'snip') { burst(now, .07, 3400, 6400, 1.4, .05); burst(now + .055, .018, 5200, 7600, 5, .05) }
      else if (cue === 'fly') burst(now, .5, 900, 2600, .7, .018)
      else if (cue === 'take') { burst(now, .06, 420, 180, 1, .07); burst(now + .02, .12, 2600, 1500, .8, .014) }
      else burst(now, .42, 2400, 900, .7, .018)
    } catch { /* The picture works without it. */ }
  }

  dispose() { const context = this.context; this.context = null; if (context) void context.close().catch(() => {}) }
}
