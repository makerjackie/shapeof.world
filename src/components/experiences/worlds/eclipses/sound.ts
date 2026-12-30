import { haptic } from '~/lib/app-bridge'
import { SceneSounds } from '~/lib/scene-sounds'
import { recordings } from './recordings'

export type Mood = { /** On the ground, in space, or on the Moon. */ where: 'ground' | 'space' | 'moon'; /** Sunlight left, 0 to 1. */ light: number; /** The sea is near. */ sea: boolean; /** How deep in the shadow, 0 to 1. */ deep: number }

export class ShadowSound extends SceneSounds<keyof typeof recordings> {
  constructor() { super(recordings) }

  private ground = false

  update({ where, sea, light }: Mood) {
    this.ground = where === 'ground'
    if (!this.on) return
    if (!this.ground) this.bank.stop()
    else this.bank.bed('shore', sea ? .68 + .32 * light : 0)
  }

  bell(high: boolean) {
    if (!this.ground) return
    haptic('tick', .42)
    if (this.on) this.bank.play('bell', .81, high ? 1.07 : .8)
  }
}
