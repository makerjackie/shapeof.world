import { SoundBank, type SoundSet } from './sound-bank'

/** Adapter for scenes that already forward their own gestures and mute state. */
export class SceneSounds<K extends string> {
  protected bank: SoundBank<K>
  protected on = false
  private closed = false

  constructor(sounds: Record<K, SoundSet[string]>) {
    this.bank = new SoundBank(sounds)
  }
  start() {
    if (this.closed) return
    this.on = true
    this.bank.open()
  }
  setOn(on: boolean) {
    if (on) this.start()
    else { this.on = false; this.bank.stop() }
  }
  dispose() {
    this.on = false
    this.closed = true
    this.bank.close()
  }
}
