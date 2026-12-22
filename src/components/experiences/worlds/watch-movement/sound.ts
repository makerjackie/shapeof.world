import { isWorldAudioMuted } from '~/lib/world-playback'

/** A dry metallic tick made from noise; nothing is recorded. */
export class Ticker {
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null
  on = false
  toggle(): boolean {
    this.on = !this.on
    if (this.on) {
      this.context ??= new AudioContext()
      void this.context.resume()
      if (!this.noise) {
        this.noise = this.context.createBuffer(1, this.context.sampleRate * .08, this.context.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / this.context.sampleRate * 95)
      }
    }
    return this.on
  }
  play(loud: number, high: boolean) {
    const c = this.context
    if (!this.on || !c || !this.noise || c.state !== 'running' || isWorldAudioMuted()) return
    const source = c.createBufferSource(), band = c.createBiquadFilter(), body = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = this.noise; band.type = 'bandpass'; band.frequency.value = high ? 4300 : 3500; band.Q.value = 5
    body.type = 'peaking'; body.frequency.value = 1500; body.gain.value = 7; gain.gain.value = loud
    source.connect(band).connect(body).connect(gain).connect(c.destination); source.start()
    source.onended = () => { source.disconnect(); gain.disconnect() }
  }
  close() { void this.context?.close(); this.context = null; this.on = false }
}
