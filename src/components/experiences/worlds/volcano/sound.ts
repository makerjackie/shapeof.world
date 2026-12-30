import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

type Vent = { rumble: number; hiss: number; bubbles: number }

/** Surface pressure opens the acoustic path. Holding the gas slider still
 * must not produce a stream of periodic bubbles. */
export function ventMix({ rumble, hiss }: Vent) {
  return {
    level: Math.min(1.12, .040 + rumble ** 1.17 + .11 * hiss),
    cutoff: 720 + 7200 * rumble + 7200 * hiss,
  }
}

export class Sound {
  private bank = new SoundBank(recordings)
  private closed = false
  private on = false
  private latest?: Vent
  private nextThunder = 0

  start() {
    if (this.closed) return
    this.on = true
    this.bank.open()
    if (this.latest) this.update(this.latest)
  }
  setOn(on: boolean) {
    if (on) this.start()
    else { this.on = false; this.nextThunder = 0; this.bank.stop() }
  }
  update(vent: Vent) {
    this.latest = vent
    if (!this.on) return
    const { level, cutoff } = ventMix(vent)
    this.bank.bed('crater', level, 1, cutoff)
  }
  thunder() {
    // A cluster of flashes produces one rolling peal. The next one must
    // arrive after this cut (up to 2.4 s), even at the shortest distance.
    const now = performance.now()
    if (!this.on || now < this.nextThunder) return
    const delay = .35 + Math.random() * .5
    if (this.bank.play('thunder', .74, 1, delay)) this.nextThunder = now + delay * 1000 + 2150
  }
  bang() {
    haptic('thud')
    if (!this.on) return
    this.bank.cancelShots()
    if (this.bank.play('blast', .86, 1, 0, 'event')) this.nextThunder = performance.now() + 2600
  }
  dispose() { this.closed = true; this.on = false; this.bank.close() }
}
