import { haptic, TimedHaptics } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

export class CardSound {
  private bank = new SoundBank(recordings, {}, 2)
  private landing = new TimedHaptics()
  listen() {
    const release = this.bank.listen()
    return () => { this.landing.clear(); release() }
  }
  stop() { this.landing.clear(); this.bank.stop() }

  lift() {
    haptic('tick')
    this.stop()
    this.bank.play('glass', .88)
  }

  settle() {
    this.stop()
    this.landing.after(340, 'tap')
    this.bank.play('settle', .92, 1, .34)
  }

  switchPower(on: boolean) {
    haptic('tick')
    this.stop()
    this.bank.play('relay', .93, on ? 1.08 : .92)
  }
}
