import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import type { StepId } from './story'

export type SoundFrame = {
  step: StepId; hour: number; rain: number; paused: boolean
  pump: number; ride: number; inside: boolean; power: number
  /** Changes with every footstep on the way home, -1 while standing. */
  foot: number; car: number
}
type Cue = 'switch' | 'door' | 'lid' | 'chime' | 'soil' | 'reset'
const part = (x: number) => Math.min(1, Math.max(0, x))

export class CompoundSound {
  private bank = new SoundBank(recordings, {}, 4)
  private paused = false
  private foot = -1

  listen() { return this.bank.listen() }

  update(f: SoundFrame) {
    if (f.paused) {
      if (!this.paused) this.bank.stop()
      this.paused = true
      this.foot = f.foot
      return
    }
    this.paused = false
    const wet = part(f.rain / 120)
    const evening = part((f.hour - 16) / 4)
    const trees = (.78 + .22 * evening) * (1 - .66 * wet)
    const water = f.step === 'water' ? .17 + .68 * part(f.pump) : wet
    const ride = f.step === 'lift' || f.inside ? part(Math.abs(f.ride) / 2) : 0
    const air = f.inside ? .27 + .36 * ride : trees + .23 * part(f.car)
    const glass = f.inside || ride > 0 ? 780 : wet || water ? 10400 : 3200 + 10600 * evening
    this.bank.bed('garden', [air, water], 1 + .14 * ride, glass)
    if (f.foot !== this.foot) {
      this.foot = f.foot
      if (f.foot >= 0) this.bank.play('step', .82, f.foot % 2 ? .98 : 1.04)
    }
  }

  cue(kind: Cue) {
    const key = kind === 'reset' ? 'switch' : kind === 'soil' ? 'step' : kind
    if (kind === 'switch' || kind === 'door' || kind === 'lid') haptic(kind === 'switch' ? 'tick' : 'tap')
    else if (kind !== 'reset') haptic('tick', .52)
    if (!this.paused) this.bank.play(key, key === 'chime' ? .87 : .96, kind === 'soil' ? .74 : 1)
  }
}

export function useCompoundSound() {
  const [audio] = useState(() => new CompoundSound())
  useEffect(() => audio.listen(), [audio])
  return audio
}
