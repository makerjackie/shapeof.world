import { FACE, HZ, roundPair, type Pair, type Strike } from './model'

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

export type Voice = {
  pitches?: Pair
  round?: number
  force?: number
  pan?: number
  delay?: number
}

/** Move both members of every doublet, not just the strongest one.
 * Symmetry merges the two modes, and damping is a separate assumption. */
export function partials(strike: Strike, pitches: Pair=HZ, round=0) {
  const output = []
  const scale = Math.sqrt((pitches.face*pitches.side)/(HZ.face*HZ.side))
  for (let i=0; i<modes.length; i+=2) {
    const a = modes[i], b = modes[i+1]
    const pair = roundPair(i===0 ? pitches : {face:a[0]*scale,side:b[0]*scale}, round)
    const axis = strike===FACE ? 2 : 3
    const weight = (a[2]+b[2]+a[3]+b[3])*.25
    const damping = i===0 ? .235 : .278*(a[1]+b[1])
    const loss = (rate: number) => (rate*(1-round)+damping*round)*Math.max(.58,scale**.36)
    output.push([pair.face, loss(a[1]), a[axis]*(1-round)+weight*round])
    output.push([pair.side, loss(b[1]), b[axis]*(1-round)+weight*round])
  }
  return output
}

export function impulse(strike: Strike, rate: number, {pitches,round=0}: Voice={}) {
  const samples = new Float32Array(Math.ceil((4.5+round*6.5) * rate))
  for (const [hz, loss, weight] of partials(strike, pitches, round)) {
    if (hz < rate*.465) resonator(samples, rate, hz, loss, weight)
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
    samples[i] *= .237 * (1 - (.63-.32*round)*(1-Math.exp(-t*2.52))) * Math.min(1, (samples.length-1-i)/(.22*rate))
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
  private buffers = new Map<string, AudioBuffer>()
  private live = new Map<AudioBufferSourceNode,{ level: GainNode; round: number; face: number }>()
  private rasp?: { source: AudioBufferSourceNode; volume: GainNode }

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

  /** Unlock inside the gesture that starts a camera move or a performance. */
  prepare() {
    if (typeof AudioContext === 'undefined' || document.hidden) return
    const ctx = this.context ?? this.open()
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    this.output.gain.cancelScheduledValues(ctx.currentTime)
    this.output.gain.setValueAtTime(1, ctx.currentTime)
    return ctx
  }

  hit(strike: Strike, options: Voice={}) {
    const ctx = this.prepare()
    if (!ctx) return
    const { force=1, pitches=HZ, round=0, delay=0, pan=0 } = options
    const scheduled = ctx.currentTime+delay
    const key = [strike,pitches.face,pitches.side,round].join('/')
    let b = this.buffers.get(key)
    if (!b) {
      const signal = impulse(strike, ctx.sampleRate,options)
      b = ctx.createBuffer(1, signal.length, ctx.sampleRate)
      b.getChannelData(0).set(signal)
      if (this.buffers.size>=12) this.buffers.delete(this.buffers.keys().next().value!)
      this.buffers.set(key,b)
    }
    if (this.live.size>=16) {
      const oldest = this.live.keys().next().value!
      this.live.get(oldest)!.level.gain.setTargetAtTime(0,ctx.currentTime,.02)
      oldest.stop(ctx.currentTime+.12)
      this.live.delete(oldest)
    }
    const source = ctx.createBufferSource()
    const level = ctx.createGain(), panner = ctx.createStereoPanner(), wood = ctx.createBiquadFilter()
    source.buffer = b
    level.gain.value = force
    wood.type = 'highshelf'
    wood.frequency.value = 1100
    wood.gain.value = Math.min(0,10*(force-1))
    panner.pan.value = pan
    source.connect(wood).connect(level).connect(panner)
    panner.connect(this.output)
    panner.connect(this.echo)
    source.onended = () => {
      this.live.delete(source)
      source.disconnect()
      wood.disconnect()
      level.disconnect()
      panner.disconnect()
    }
    this.live.set(source,{level,round,face:pitches.face})
    source.start(Math.max(scheduled,ctx.currentTime))
  }

  /** During a pass the surviving centre resonance glides with the wall.
   * Only the centre is played here. The next impulse also updates the
   * much fainter partner independently. */
  retune(face: number) {
    if (!this.context) return
    for (const [source,voice] of this.live) {
      source.playbackRate.setTargetAtTime(face/voice.face,this.context.currentTime,.018)
    }
  }

  damp(round: number) {
    if (!this.context) return
    const now = this.context.currentTime
    for (const [note,voice] of this.live) {
      if (voice.round<=round+.04) continue
      voice.level.gain.setTargetAtTime(0,now,.065)
      note.stop(now+.38)
      this.live.delete(note)
    }
  }

  /** The rasp is made from dry filtered noise with an uneven grain. */
  rub(strength: number) {
    const ctx = this.prepare()
    if (!ctx) return
    if (!this.rasp) {
      const source = ctx.createBufferSource(), volume = ctx.createGain(), band = ctx.createBiquadFilter()
      const buffer = ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
      const channel = buffer.getChannelData(0)
      let grain = 0
      for (let i=0;i<channel.length;i++) {
        grain += (Math.random()-grain)*.008
        channel[i] = (Math.random()-.5)*grain**2
      }
      source.buffer = buffer
      band.type = 'bandpass'
      band.frequency.value = 2450
      band.Q.value = .84
      volume.gain.value = 0
      source.loop = true
      source.connect(band).connect(volume).connect(this.output)
      source.start()
      this.rasp = {source,volume}
      source.onended = () => {
        if (this.rasp?.source===source) this.rasp = undefined
        source.disconnect()
        band.disconnect()
        volume.disconnect()
      }
    }
    const {volume,source} = this.rasp
    source.playbackRate.setTargetAtTime(.48+.63*strength,ctx.currentTime,.032)
    volume.gain.cancelScheduledValues(ctx.currentTime)
    volume.gain.setTargetAtTime(.04+.21*strength,ctx.currentTime,.008)
    volume.gain.setTargetAtTime(0,ctx.currentTime+.04,.036)
    source.stop(ctx.currentTime+.29)
  }

  stop() {
    if (!this.context) return
    const now = this.context.currentTime
    this.output.gain.setTargetAtTime(0,now,.005)
    for (const [source] of this.live) source.stop(now+.025)
    this.live.clear()
    this.rasp?.source.stop(now+.025)
    this.rasp = undefined
  }

  dispose() {
    this.stop()
    void this.context?.close().catch(() => {})
    this.context = null
    this.buffers.clear()
  }
}

