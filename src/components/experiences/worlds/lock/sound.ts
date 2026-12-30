import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { haptic } from '~/lib/app-bridge'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { FLAT, PITCH, SLOPE, STATIONS, TIP_RADIUS, TRAVEL } from './model'

// The last flank still touches the round nose for this much of the flat.
// At each pitch several pins can settle at once. Give that one contact a
// different mass, not a chorus of simultaneous clicks.
const atFlat = FLAT / 2 - (TIP_RADIUS * (Math.hypot(1, SLOPE) - 1)) / SLOPE
export function contacts(from: number, to: number) {
  const direction = Math.sign(to - from)
  return STATIONS.map((_, i) => TRAVEL - i * PITCH - direction * atFlat)
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => (x - from) * direction > 0 && (to - x) * direction >= 0)
    .sort((a, b) => (a.x - b.x) * direction)
}

export class Sound {
  private bank = new SoundBank(recordings)
  muted = true
  private ctx?: AudioContext
  private last = -1
  private lastStop = -1
  private get quiet() {
    return this.muted || document.hidden || isWorldAudioMuted() || isWorldPaused()
  }
  wake = () => {
    if (this.quiet || !window.AudioContext) return
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' })
      } catch {
        return
      }
    }
    this.bank.open(this.ctx)
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }
  play(heavy = false, i = 0) {
    this.hit(heavy ? 'stop' : 'pin', i)
  }
  hit(what: 'pin' | 'wall' | 'latch' | 'stop' | 'wood' | 'file', i = 0, delay = 0) {
    if (what === 'pin' || what === 'latch') haptic(what === 'pin' ? 'tick' : 'thud')
    if (what === 'wood' || what === 'file') haptic(what === 'wood' ? 'tap' : 'tick', .6)
    const c = this.ctx
    if (!c || this.quiet || c.state === 'closed') return
    const heavy = what !== 'pin' && what !== 'wall'
    if (!heavy && c.currentTime - this.last < 0.021) return
    // Reduced motion may open all three miniature doors in the same frame.
    // Identical, simultaneous impacts would add in phase and clip.
    if (what === 'stop' || what === 'latch') {
      const when = c.currentTime + delay
      if (when - this.lastStop < 0.021) return
      this.lastStop = when
    }
    this.last = c.currentTime
    if (what === 'pin' || what === 'wall') this.bank.play('pin', what === 'pin' ? .85 : .81, 1.04 - .02 * i)
    else if (what === 'latch') this.bank.play('turn', .96, 1, delay, 'event')
    else if (what === 'stop') this.bank.play('stop', .89, 1, delay)
    else this.bank.play(what, .97, 1, delay)
  }
  stop = () => {
    this.bank.stop()
    this.last = -1
    this.lastStop = -1
  }
  close() {
    this.stop()
    void this.ctx?.close().catch(() => {})
    this.bank.close()
    this.ctx = undefined
    this.last = -1
  }
}
