import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

export type Mood = { /** Kilometres above the shore; null in the views from far away. */ height: number | null; sea: boolean; /** How strong the lights are, 0 to 1. */ glow: number }

export class ShoreSound {
  private bank = new SoundBank(recordings)
  private on = false
  private closed = false

  start() { if (!this.closed) { this.on = true; this.bank.open() } }
  setOn(on: boolean) {
    if (on) this.start()
    else { this.on = false; this.bank.stop() }
  }
  update({ height, sea }: Mood) {
    if (!this.on) return
    // Only the shore produces sound. The light and vacuum remain silent.
    if (sea && height !== null && height < 2) this.bank.bed('shore', Math.exp(-height / .75))
    else this.bank.stop()
  }
  dispose() { this.closed = true; this.on = false; this.bank.close() }
}
