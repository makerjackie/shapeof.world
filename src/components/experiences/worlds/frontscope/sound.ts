import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

export class WeatherSound {
  private bank = new SoundBank(recordings)

  start() { this.bank.open() }

  /** Rain and wind vary independently. The closed window muffles both. */
  update(rain: number, wind: number, indoors: boolean) {
    const air = wind * (indoors ? .25 : .95)
    const drops = rain * (indoors ? .62 : 1) * (.52 + wind)
    this.bank.bed('weather', [air, drops], 1, indoors ? 1900 : 6200)
  }

  thunder(near: number) {
    // This propagation delay belongs to the lightning model.
    const strength = Math.sqrt(near)
    haptic('rumble', .52 * strength)
    this.bank.play('thunder', strength, 1, 1.7 - near, 'event', { pan: 0, hz: 910 + 2630 * strength })
  }

  stop() { this.bank.close() }
}
