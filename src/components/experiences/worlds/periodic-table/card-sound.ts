import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

export class CardSound {
  private bank = new SoundBank(recordings, {}, 2)
  listen() { return this.bank.listen() }
  stop() { this.bank.stop() }

  lift() {
    haptic('tick', .42)
    this.stop()
    this.bank.play('glass', .88)
  }

  settle() {
    haptic('tap', .52)
    this.stop()
    this.bank.play('settle', .92)
  }

  switchPower(on: boolean) {
    haptic('tick', .52)
    this.stop()
    this.bank.play('relay', .93, on ? 1.08 : .92)
  }
}
