import { HZ, type Strike } from './model'

/** The same resonator is struck at two positions. Base pair from museum
 * measurements. Upper doublet ratios from Tsai et al., table 1. See SOURCES.
 * Entries contain frequency, amplitude decay rate, face and side weights. */
const relative = HZ.face / 494
const modes = [
  [HZ.face, .89, 1, .079],
  [HZ.side, 1.53, .088, 1],
  // (3,0), (4,0), (5,0)
  [1399*relative, 3.85, .319, .103],
  [1535*relative, 4.21, .092, .343],
  [2626*relative, 5.46, .178, .071],
  [2705*relative, 6.8, .042, .142],
  [4115*relative, 9.2, .071, .052],
  [4198*relative, 10.6, .056, .064],
  // The ring modes supply the brief metallic beating during the attack.
  [1671*relative, 5.8, .072, .034],
  [1493*relative, 5.7, .032, .077],
  [1886*relative, 5.6, .085, .038],
  [1867*relative, 6.5, .036, .076],
  [2850*relative, 8.9, .061, .053],
  [3381*relative, 9.7, .034, .045],
  [3270*relative, 10.7, .032, .025],
  [3240*relative, 10.2, .024, .036],
  [4765*relative, 15, .053, .025],
  [4879*relative, 16, .023, .038],
  [5774*relative, 25, .031, .041],
  [5378*relative, 21, .038, .033],
] as const

/** Impulse response of a damped oscillator, accumulated with a two-pole
 * recurrence. Everything is derived locally, no recordings or player. */
function resonator(out: Float32Array, rate: number, hz: number, loss: number, weight: number) {
  const w = 2 * Math.PI * hz / rate, r = Math.exp(-loss/rate)
  const a = 2*r*Math.cos(w), b = r*r, limit = Math.min(out.length, Math.ceil(10*rate/loss))
  let prev = -weight*Math.sin(w)/r, now = 0
  for (let i = 0; i < limit; i++) {
    out[i] += now
    const next = a*now - b*prev
    prev = now
    now = next
  }
}

export function impulse(strike: Strike, rate: number) {
  const samples = new Float32Array(Math.ceil(4.5 * rate))
  for (const [hz, loss, a, b] of modes) {
    resonator(samples, rate, hz, loss, strike === 'face' ? a : b)
  }
  // Two short, broad wooden resonances and the contact noise of the mallet.
  resonator(samples, rate, 370, 142, .67)
  resonator(samples, rate, 1470, 238, .21)
  let seed = 381, low = 0
  for (let i = 0; i < rate*.05; i++) {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    low += .52 * (seed / 2147483648 - low)
    samples[i] = (samples[i] + .52 * low * Math.exp(-i/(rate*.0067))) * Math.min(1, i/(rate*.00075))
  }
  // The middle layer is struck with a light mallet. Dampen its lingering
  // sound for repeated strikes and fade smoothly to a true zero.
  for (let i = 0; i < samples.length; i++) {
    const t = i/rate
    samples[i] *= .237 * (.37 + .63 * Math.exp(-t*2.52)) * Math.min(1, (samples.length-1-i)/(.22*rate))
  }
  return samples
}

/** Short reflections from floor, pillars and roof, followed by a progressively
 * denser tail. A different deterministic sequence in each ear gives width. */
function room(context: AudioContext) {
  const rate = context.sampleRate, response = context.createBuffer(2, Math.ceil(.88 * rate), rate)
  for (let c = 0; c < 2; c++) {
    const data = response.getChannelData(c)
    let seed = 2001+c, filtered = 0
    for (let i = Math.round(.043*rate); i < data.length; i++) {
      seed = Math.imul(1664525, seed) + 1013904223 | 0
      filtered += .35 * (seed / 2147483648 - filtered)
      data[i] = filtered * .027 * Math.exp(-7.35*i/rate)
    }
    for (const [i, time] of [.007, .016, .028, .042, .060, .097].entries()) {
      data[Math.round((time+.0014*c*(i%2 ? 1 : -1))*rate)] += .147 / (1+.35*i)
    }
  }
  return response
}

export class BronzeVoice {
  private context: AudioContext | null = null
  private output!: GainNode
  private echo!: ConvolverNode
  private buffers = new Map<Strike, AudioBuffer>()
  private live = new Set<AudioBufferSourceNode>()

  private open() {
    const ctx = this.context = new AudioContext({ latencyHint: 'interactive' })
    this.output = ctx.createGain()
    this.echo = ctx.createConvolver()
    this.echo.normalize = false
    this.echo.buffer = room(ctx)
    this.echo.connect(this.output)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -7
    limiter.ratio.value = 12
    limiter.knee.value = 4
    limiter.attack.value = .002
    limiter.release.value = .15
    this.output.connect(limiter).connect(ctx.destination)
    return ctx
  }

  hit(strike: Strike) {
    if (typeof AudioContext === 'undefined' || document.hidden) return
    const ctx = this.context ?? this.open()
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    this.output.gain.cancelScheduledValues(ctx.currentTime)
    this.output.gain.setValueAtTime(1, ctx.currentTime)
    let b = this.buffers.get(strike)
    if (!b) {
      const signal = impulse(strike, ctx.sampleRate)
      b = ctx.createBuffer(1, signal.length, ctx.sampleRate)
      b.getChannelData(0).set(signal)
      this.buffers.set(strike, b)
    }
    if (this.live.size >= 8) {
      const oldest = this.live.values().next().value!
      oldest.stop()
      this.live.delete(oldest)
    }
    const source = ctx.createBufferSource()
    source.buffer = b
    source.connect(this.output)
    source.connect(this.echo)
    source.onended = () => { this.live.delete(source); source.disconnect() }
    this.live.add(source)
    source.start()
  }

  stop() {
    if (!this.context) return
    this.output.gain.setTargetAtTime(0, this.context.currentTime, .005)
    for (const source of this.live) source.stop(this.context.currentTime+.025)
    this.live.clear()
  }

  dispose() {
    this.stop()
    void this.context?.close().catch(() => {})
    this.context = null
    this.buffers.clear()
  }
}

