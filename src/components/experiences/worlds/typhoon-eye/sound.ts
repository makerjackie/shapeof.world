import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { haptic } from '~/lib/app-bridge'
import { megi, smooth, windAt } from './model'

/** Wind, rain, sea and thunder. Every layer follows where the visitor is and how hard it blows. */

export const layerNames = ['high', 'band', 'wall', 'rain', 'sea', 'eye'] as const
export type LayerName = (typeof layerNames)[number]
export type Levels = Record<LayerName, number>
const shots = ['thunder1', 'thunder2', 'thunder3', 'gust', 'burst'] as const
export type ShotName = (typeof shots)[number]

/** A stable gain curve lets a listener sweep back and forth to locate
 * the strongest ring. Random gusts belong in the flight, not the gauge. */
export function probeSound(radius: number) {
  const flow = windAt(radius) / megi.wind
  const heart = 1 - smooth(3, 13, radius)
  const levels: Levels = {
    high: 0.08, band: 0.5 * flow, wall: 0.9 * flow ** 3, rain: 0.54 * flow ** 2,
    sea: 0.1 + 0.27 * flow, eye: 0.24 * heart,
  }
  return { levels, muffle: 0.7 * heart, flow }
}

// One wall recording supplies all six model weights. In the eye the
// camera hears the gale through a narrow band, not a synthetic oscillator.
export function stormMix(v: Levels, muffle: number, flow?: number) {
  const wind = flow ?? Math.min(1, .93 * v.wall + .5 * v.band + .12 * v.sea + .18 * v.rain)
  const active = layerNames.some(key => v[key] > .001)
  const level = flow === undefined
    ? .45 * v.high + .67 * v.band + 1.04 * v.wall + .23 * v.rain + .42 * v.sea + .25 * v.eye
    : .33 + 1.37 * wind ** 1.62
  return {
    gain: active ? Math.min(1.69, level) : 0,
    rate: .89 + .11 * wind,
    cutoff: 15500 * (.49 + .51 * wind) * .028 ** muffle,
  }
}

export class StormSound {
  private bank = new SoundBank(recordings)
  private on = false
  private closed = false

  start() {
    if (this.closed || typeof window === 'undefined' || document.hidden) return
    this.on = true
    this.bank.open()
  }
  setOn(on: boolean) {
    if (on) this.start()
    else { this.on = false; this.bank.stop() }
  }
  probe(radius: number, angle: number) {
    const { levels, muffle, flow } = probeSound(radius)
    this.update(levels, muffle, -Math.cos(angle), flow)
  }
  update(levels: Levels, muffle: number, side: number, windRatio?: number) {
    if (!this.on) return
    const { gain, rate, cutoff } = stormMix(levels, muffle, windRatio)
    this.bank.bed('wall', gain, rate, cutoff, side * muffle * .58)
  }
  cancelShots() { this.bank.cancelShots() }
  shot(name: ShotName, volume: number, wait = 0, side = 0, dull = 0) {
    if (!wait) haptic(name === 'burst' ? 'thud' : 'rumble', volume)
    if (!this.on) return
    const near = name === 'gust' || name === 'burst'
    const rate = name === 'thunder2' ? .88 : name === 'thunder3' ? 1.09 : 1
    this.bank.play(near ? name : 'thunder', volume, rate, wait, name === 'burst' ? 'event' : 'action', {
      pan: side, hz: 16000 * .043 ** dull,
    })
  }
  dispose() {
    this.closed = true
    this.setOn(false)
    this.bank.close()
  }
}
