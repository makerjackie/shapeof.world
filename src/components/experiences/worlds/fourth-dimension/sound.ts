import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { SceneAudio } from '~/lib/ambient-audio'

export class RoomSound extends SceneAudio {
  private bank = new SoundBank(recordings)

  override start() {
    super.start()
    if (this.context) this.bank.open(this.context)
  }
  override setOn(on: boolean) {
    if (!on) this.bank.stop()
    super.setOn(on)
  }
  override dispose() {
    this.bank.close()
    super.dispose()
  }

  knock(steel: boolean) {
    haptic(steel ? 'thud' : 'tap', steel ? .62 : .42)
    if (this.on) this.bank.play(steel ? 'steel' : 'paper', .91)
  }

  quack() {
    haptic('tap', .46)
    if (this.on) this.bank.play('duck', .87)
  }

  /** The direction of the pitch sweep encodes motion in the extra dimension. */
  slip(out: boolean) {
    haptic('tick', .37)
    const c = this.context
    if (!this.on || !c || !this.master || c.state !== 'running') return
    const now = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.frequency.setValueAtTime(out ? 330 : 880, now)
    o.frequency.exponentialRampToValueAtTime(out ? 990 : 392, now + .35)
    g.gain.setValueAtTime(.0001, now)
    g.gain.linearRampToValueAtTime(.52, now + .05)
    g.gain.exponentialRampToValueAtTime(.0001, now + .42)
    o.connect(g).connect(this.master)
    o.start(now)
    o.stop(now + .45)
    o.onended = () => { o.disconnect(); g.disconnect() }
  }
}
