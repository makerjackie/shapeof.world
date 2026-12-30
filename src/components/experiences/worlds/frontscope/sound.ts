/** Rain, wind and thunder, made on the spot from noise. They follow the weather and the site's sound button. */
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'

export class WeatherSound {
  private context: AudioContext | null = null
  private rain: { gain: GainNode; tone: BiquadFilterNode } | null = null
  private wind: GainNode | null = null
  private noise: AudioBuffer | null = null

  private get quiet() { return document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted() }

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.context || this.quiet || typeof window.AudioContext !== 'function') return
    try {
      const context = this.context = new AudioContext(), length = context.sampleRate * 3, noise = this.noise = context.createBuffer(1, length, context.sampleRate), data = noise.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
      const loop = (kind: BiquadFilterType, frequency: number, q: number) => {
        const source = context.createBufferSource(), tone = context.createBiquadFilter(), gain = context.createGain()
        source.buffer = noise; source.loop = true; tone.type = kind; tone.frequency.value = frequency; tone.Q.value = q; gain.gain.value = 0
        source.connect(tone).connect(gain).connect(context.destination); source.start(); return { gain, tone }
      }
      this.rain = loop('lowpass', 5200, .2); this.wind = loop('bandpass', 260, .7).gain
    } catch { this.context = null }
  }

  /** `rain` and `wind` from 0 to 1; indoors both are duller. */
  update(rain: number, wind: number, indoors: boolean) {
    if (!this.context || !this.rain || !this.wind) return
    const now = this.context.currentTime, on = this.quiet ? 0 : 1
    this.rain.gain.gain.setTargetAtTime(on * rain * (indoors ? .075 : .05), now, .25); this.rain.tone.frequency.setTargetAtTime(indoors ? 1900 : 5200, now, .2)
    this.wind.gain.setTargetAtTime(on * wind * (indoors ? .02 : .045), now, .3)
  }

  thunder(near: number) {
    window.setTimeout(() => haptic('rumble', near), 1000 * (1.7 - near))
    const { context, noise } = this; if (!context || !noise || this.quiet) return
    const at = context.currentTime + 1.7 - near, source = context.createBufferSource(), tone = context.createBiquadFilter(), gain = context.createGain()
    source.buffer = noise; source.playbackRate.value = .32; tone.type = 'lowpass'; tone.frequency.setValueAtTime(190 + 260 * near, at); tone.frequency.exponentialRampToValueAtTime(55, at + 2.6)
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.34 * near, at + .05); gain.gain.exponentialRampToValueAtTime(.12 * near + .001, at + .7); gain.gain.linearRampToValueAtTime(.17 * near, at + 1); gain.gain.exponentialRampToValueAtTime(.0005, at + 3.4)
    source.connect(tone).connect(gain).connect(context.destination); source.start(at); source.stop(at + 3.5); source.onended = () => { source.disconnect(); tone.disconnect(); gain.disconnect() }
  }

  stop() { void this.context?.close().catch(() => {}); this.context = null; this.rain = this.wind = null }
}
