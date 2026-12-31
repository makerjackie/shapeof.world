import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

export class Air {
  private bank = new SoundBank(recordings)
  private on = false
  private closed = false

  start() { if (!this.closed) { this.on = true; this.bank.open() } }
  setOn(on: boolean) {
    if (on) this.start()
    else { this.on = false; this.bank.stop() }
  }
  private falling = false
  update(strength: number) {
    this.falling = strength === 1
    if (this.on) this.bank.bed('air', this.falling ? 1 : 0)
  }
  private weather?: { temp: number; wet: number }

  chime(temp: number, wet: number) {
    // In the time lapse many consecutive minutes of weather are alike.
    // Mark a change of conditions, never tick the minute hand.
    if (!this.falling && this.weather && Math.abs(temp - this.weather.temp) < 2.5 && Math.abs(wet - this.weather.wet) < .33) return
    this.weather = !this.falling ? { temp, wet } : undefined
    if (!this.on) return
    // Preserve the temperature mapping of the illustrative growth cue.
    const step = [0, 2, 4, 7, 9][Math.round(-temp) % 5] + 12 * Math.floor(-temp / 12)
    this.bank.play('frost', .78 + .14 * wet, 2 ** (step / 48))
  }
  dispose() { this.on = false; this.closed = true; this.bank.close() }
}
