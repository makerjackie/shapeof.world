import { useEffect, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { HERO, crossingX } from './car-motion'

export type SoundFrame = {
  scene: string
  distance: number
  /** Normalised rain, discharge, traffic slowdown and proximity to the road. */
  rain?: number
  paused?: boolean
  waterFlow?: number
  barrier?: number
  depth?: number
  pump?: number
  train?: number
  slow?: number
  proximity?: number
  /** Progress of the current action, 0 to 1. */
  action?: number
}
type Cue = 'clear' | 'gate' | 'valve' | 'switch' | 'reset' | 'signal'

const fraction = (x: number) => Math.min(1, Math.max(0, x))
const width = (x: number) => Math.min(1, Math.max(-1, x))

export class CitySound {
  private bank = new SoundBank(recordings, {}, 5)
  private previous?: SoundFrame
  private paused = false

  listen() { return this.bank.listen() }

  muteUntilNextFrame() {
    this.paused = true
    this.previous = undefined
    this.bank.stop()
  }

  update(frame: SoundFrame) {
    if (frame.paused) {
      if (!this.paused) this.muteUntilNextFrame()
      return
    }
    this.paused = false
    const { scene, distance, train } = frame
    const last = this.previous
    this.previous = frame
    const street = scene === 'street' || scene === 'return'
    const storm = scene === 'storm' || scene === 'tide' || scene === 'entrance'
    const metro = scene === 'metro'
    const rain = fraction(frame.rain ?? 0)
    const flow = Math.sqrt(fraction(frame.waterFlow ?? 1))
    const pump = fraction(frame.pump ?? 0)
    const proximity = fraction(frame.proximity ?? (street ? .9 : storm ? .52 : .09))
    const traffic = street ? .74 + .22 * proximity : storm ? .57 : scene === 'slice' ? .68 : .34
    const water = scene === 'outfall' ? .73 : scene === 'tap' ? .86 * (frame.action ?? 0) :
      storm ? rain * (.36 + .63 * flow) : scene === 'slice' ? .39 : rain * .52
    const depth = frame.depth ?? .011
    const car = crossingX(distance)
    const pan = street ? .35 * width(car / 6) / (1 + .015 * car * car) : -.1
    const cutoff = street || storm ? 12000 : scene === 'outfall' || scene === 'tap' ? 5200 : 1800
    this.bank.bed('street', [traffic * (1 - .28 * (frame.slow ?? 0)), water + .21 * pump], 1, cutoff, pan)

    if (last?.scene !== scene) {
      if (last) this.bank.cancelShots()
      if (last && scene === 'lamp') this.cue('switch')
      return
    }
    // Match the animated axles at the low point, never a repeating timer.
    const delta = distance - last.distance
    if ((street || scene === 'storm') && delta > 0 && delta < 3.5 && depth > .0001) {
      for (const axle of [HERO.axle, -HERO.axle]) {
        const x = car + axle + .65
        if (x >= 0 && x < delta) this.bank.play('splash', .86 * fraction(depth / .009) * proximity, 1.12, 0, 'action',
          { pan: axle > 0 ? -.18 : .21, hz: 7600 })
      }
    }
    const gate = frame.barrier ?? 0, prior = last.barrier ?? 0
    if ((metro || scene === 'entrance') && ((gate >= .98 && prior < .98) || (gate <= .02 && prior > .02))) this.cue('gate')
    if (pump > .4 && (last.pump ?? 0) <= .4) this.cue('switch')
    // One train on departure, never a pulsing rumble on a stationary platform.
    if (metro && train !== undefined && last.train !== undefined && last.train < -9 && train >= -9 && train - last.train < 5) {
      this.bank.play('metro', .78, 1, 0, 'event')
    }
  }

  cue(kind: Cue) {
    const key = kind === 'clear' ? 'splash' : kind === 'gate' || kind === 'valve' ? kind : 'switch'
    if (kind !== 'reset') haptic(kind === 'gate' || kind === 'valve' ? 'tap' : 'tick')
    if (!this.paused) this.bank.play(key, .96)
  }
}

export function useCitySound() {
  const { muted, toggleMuted } = useSiteBgm()
  const [audio] = useState(() => new CitySound())
  useEffect(() => audio.listen(), [audio])
  return { audio, sound: !muted, toggleSound: toggleMuted }
}
