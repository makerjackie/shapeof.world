import { clamp, ease, LENGTH, mix, SECTIONS, solve, strike, TAU } from './model'
import { ROW } from './spiral'
import { remaining } from './hearing'

/** A wide voicing so the three places can be seen separately. Three synthesized pure tones. */
export const CHORD = [130.81, 659.26, 3135.96]
export function slow(hz: number) {
  return Math.round(hz)
}

type Voice = { hz: number; started: number; rate: number; response: ReturnType<typeof strike> }

export class Waves {
  private voices: Voice[] = []
  private previous = new Float32Array(ROW)
  private start = 0
  private blend = 0
  private cache = new Map<number, ReturnType<typeof strike>>()
  private time = 0
  private loss = 0
  private rate = 48000
  private sensitivity = new Float32Array(SECTIONS + 1).fill(1)
  constructor(readonly data: Float32Array) {}

  /** Keep a short crossfade on a new gesture so the old wave dies where it was.
   * Dragging samples the settled response, pressing a new note also shows the attack. */
  excite(pitches: number[], instant: boolean, still: boolean, scale?: number) {
    if (!pitches.length && !this.voices.length) return
    this.previous.set(this.data.subarray(3 * ROW))
    this.start = this.time
    // A glissando changes the response under the advancing carrier. Restarting
    // at a fixed phase for every pointer event freezes the travelling wave.
    const prior = pitches.length === 1 && this.voices.length === 1 && instant ? this.voices[0] : undefined
    const phase = prior ? ((this.time - prior.started) * prior.rate) % 1 : 0
    const nearby = prior && Math.abs(Math.log2(pitches[0] / prior.hz)) < 0.25
    this.blend = still || nearby ? 0 : instant ? 0.06 : 0.18
    this.voices = pitches.map((hz) => {
      let response = this.cache.get(hz)
      if (!response) {
        if (instant) {
          // Many positions per second: a single complex solve per pitch.
          const { real, imag, peak, magnitude, peakMM } = solve(hz)
          const norm = 1 / magnitude[peak]
          const displacement = new Float32Array(SECTIONS + 1),
            strength = Float32Array.from(magnitude, (x) => norm * x)
          response = {
            hz,
            displacement,
            strength,
            peakMM,
            sample(cycles) {
              const x = norm * Math.cos(TAU * cycles),
                y = norm * Math.sin(TAU * cycles)
              for (let j = 0; j <= SECTIONS; j++) displacement[j] = x * real[j] - y * imag[j]
            },
          }
        } else {
          response = strike(hz)
          if (this.cache.size >= 8) this.cache.delete(this.cache.keys().next().value!)
          this.cache.set(hz, response)
        }
      }
      const rate = hz / (scale ?? slow(hz))
      return { hz, started: this.time - (instant || still ? 8 + phase : 0) / rate, rate, response }
    })
  }

  /** What remains audible in the comparison. Keep the physical wave solver intact.
   * This display is the filtered response, not a claim that the fluid has stopped moving. */
  filter(loss: number, sampleRate = 48000) {
    if (loss === this.loss && this.rate === sampleRate) return
    this.loss = loss
    this.rate = sampleRate
    for (let j = 0; j <= SECTIONS; j++) {
      const sensitivity = remaining((LENGTH * j) / SECTIONS, loss, sampleRate)
      this.sensitivity[j] = sensitivity
      this.data[3 * ROW + j * 4 + 2] = 1 - sensitivity
    }
  }
  get moving() {
    return this.voices.length > 0 || this.time < this.start + this.blend
  }

  advance(delta: number) {
    this.time += delta
    const t = this.blend === 0 ? 1 : ease((this.time - this.start) / this.blend)
    for (const { response, rate, started } of this.voices) response.sample((this.time - started) * rate)
    for (let j = 0; j <= SECTIONS; j++) {
      let shift = 0,
        sum = 0
      for (const { response } of this.voices) {
        shift += response.displacement[j]
        sum += response.strength[j] ** 2
      }
      const i = 4 * j
      this.data[3 * ROW + i] = mix(this.previous[i], shift * this.sensitivity[j], t)
      this.data[3 * ROW + i + 1] = mix(this.previous[i + 1], clamp(Math.sqrt(sum)) * this.sensitivity[j], t)
    }
  }
}
