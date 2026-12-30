import { haptic } from '~/lib/app-bridge'
import { SceneSounds } from '~/lib/scene-sounds'
import { recordings } from './recordings'

export class Ground extends SceneSounds<keyof typeof recordings> {
  constructor() { super(recordings) }

  private lastCreak = -Infinity

  /** The actual ground motion controls both intensity and bandwidth. */
  level(value: number) {
    if (value > .12) haptic('rumble', value)
    if (!this.on) return
    const k = Math.min(1, Math.max(0, value))
    this.bank.bed('ground', k ** .98, 1, 900 + 4000 * k)
  }

  crack(magnitude: number) {
    const k = Math.min(1, Math.max(.05, (magnitude - 4) / 3.2))
    haptic('thud', .3 + .7 * k)
    if (this.on) this.bank.play('fracture', k, 1.17 - .23 * k, 0, 'event')
  }

  creak(strain: number) {
    const now = performance.now()
    if (now - this.lastCreak < 240) return
    this.lastCreak = now
    haptic('tick', .32)
    if (this.on) this.bank.play('strain', .65 + .24 * strain, .88)
  }

  /** A wooden block, with no resemblance to an emergency warning siren. */
  knock() {
    haptic('tap', .68)
    if (!this.on) return
    for (const delay of [0, .3, .45]) this.bank.play('block', .94, 1, delay)
  }
}
