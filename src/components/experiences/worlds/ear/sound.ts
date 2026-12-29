import { CONTACT, RUSTLE } from './rustle'
import { clamp } from './model'
import { CENTRE, CUT_DB, FILTERS, Q_NOTCH } from './hearing'

/** A soft sine tone. Amplitudes are digital gains only, not a calibrated SPL. */
export const MAX_GAIN = 0.032
export function levelFor(hz: number) {
  return MAX_GAIN * Math.min(1, 900 / hz) ** 0.75
}

/** Estimate the period of a short voiced segment. Take the first reliable peak of
 * normalized autocorrelation to avoid locking to an integer multiple of the period. */
export function humPitch(samples: Float32Array, rate: number) {
  let energy = 0
  for (const x of samples) energy += x * x
  const rms = Math.sqrt(energy / samples.length)
  if (rms < 0.008) return null
  const min = Math.floor(rate / 820),
    max = Math.min(Math.floor(rate / 80), samples.length >> 1)
  const score = (lag: number) => {
    let cross = 0,
      aa = 0,
      bb = 0
    for (let j = 0; j < samples.length - max; j += 3) {
      const a = samples[j],
        b = samples[j + lag]
      cross += a * b
      aa += a * a
      bb += b * b
    }
    return (2 * cross) / (aa + bb + 1e-15)
  }
  let left = score(min - 1),
    centre = score(min)
  for (let i = min; i < max; i++) {
    const right = score(i + 1)
    if (centre > 0.82 && left < centre && centre >= right) {
      const lag = i + (0.5 * (right - left)) / (2 * centre - left - right)
      return { hz: Math.round(rate / lag), level: clamp(rms * 11, 0.21, 1) }
    }
    left = centre
    centre = right
  }
  return null
}

type Voice = { osc: OscillatorNode; gain: GainNode }
export class Sound {
  private ctx: AudioContext | null = null
  private voices: Voice[] = []
  private enabled = false
  private filters: BiquadFilterNode[] = []
  private master: GainNode | null = null
  private limiter: WaveShaperNode | null = null
  private scheduled = false
  private foliage: AudioBufferSourceNode | null = null
  get sampleRate() {
    return this.ctx?.sampleRate ?? 48000
  }
  /** Wait for a gesture even on an incoming link that opens during a melody. */
  arm() {
    this.enabled = true
  }
  private signal(ctx: AudioContext, loss: number) {
    if (!this.limiter) {
      const limit = (this.limiter = ctx.createWaveShaper())
      // Cap the sum, including overlapping releases, filtered transients and leaf noise.
      limit.curve = Float32Array.from({ length: 32769 }, (_, i) => clamp((i / 16384 - 1) / MAX_GAIN, -1, 1))
      this.master = ctx.createGain()
      this.master.gain.value = MAX_GAIN
      limit.connect(this.master).connect(ctx.destination)
      this.filters = Array.from({ length: FILTERS }, () => {
        const section = ctx.createBiquadFilter()
        section.type = 'peaking'
        section.frequency.value = CENTRE
        section.Q.value = Q_NOTCH
        return section
      })
      this.filters.forEach((filter, i) => filter.connect(this.filters[i + 1] ?? limit))
    }
    if (loss <= 0) return this.limiter
    for (const section of this.filters) section.gain.value = -CUT_DB * clamp(loss)
    return this.filters[0]
  }
  private muted = true
  private stream: MediaStream | null = null
  private stamp = 0
  private timer = 0
  private input: MediaStreamAudioSourceNode | null = null

  private context() {
    if (typeof AudioContext === 'undefined') return null
    try {
      const ctx = (this.ctx ??= new AudioContext())
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      return ctx
    } catch {
      return null
    }
  }
  silence(muted: boolean) {
    this.muted = muted
    // A scheduled passage keeps its place behind a silent master when
    // muted mid-phrase. A held or dragged tone must stop altogether.
    if (muted && !this.scheduled) this.hush()
    if (this.master) this.master.gain.value = muted ? 0 : MAX_GAIN
  }
  hush() {
    this.scheduled = false
    const t = this.ctx?.currentTime ?? 0
    if (this.foliage) {
      this.foliage.stop()
      this.foliage = null
    }
    for (const { gain, osc } of this.voices) {
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0, t, 0.008)
      osc.stop(t + 0.06)
    }
    this.voices = []
  }
  play(hz: readonly number[], seconds = 1.36, drag = false, loss = 0) {
    if (!this.enabled || this.muted || document.hidden || this.stream) return
    const ctx = this.context()
    if (!ctx) return
    const now = ctx.currentTime
    const signal = this.signal(ctx, loss)
    if (drag && hz.length === 1 && this.voices.length === 1) {
      const { osc, gain } = this.voices[0]
      osc.frequency.setTargetAtTime(hz[0], now, 0.012)
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(levelFor(hz[0]), now, 0.012)
      if (Number.isFinite(seconds)) {
        gain.gain.setTargetAtTime(0, now + seconds, 0.055)
        osc.stop(now + seconds + 0.4)
      }
      return
    }
    this.hush()
    this.tones(ctx, signal, hz, now, seconds)
  }
  private tones(
    ctx: AudioContext,
    signal: AudioNode,
    hz: readonly number[],
    now: number,
    seconds: number,
    span = Infinity,
  ) {
    for (const f of hz) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      osc.frequency.value = f
      gain.gain.value = 0
      gain.gain.setTargetAtTime(levelFor(f) / hz.length, now, 0.012)
      if (Number.isFinite(seconds)) gain.gain.setTargetAtTime(0, now + seconds, 0.075)
      if (Number.isFinite(span)) gain.gain.setTargetAtTime(0, now + span, 0.008)
      osc.connect(gain).connect(signal)
      const voice = { osc, gain }
      this.voices.push(voice)
      osc.onended = () => {
        osc.disconnect()
        gain.disconnect()
        this.voices = this.voices.filter((v) => v !== voice)
        if (!this.voices.length) this.scheduled = false
      }
      osc.start(now)
      if (Number.isFinite(seconds)) osc.stop(now + Math.min(seconds + 0.5, span + 0.06))
    }
  }

  /** Both passes use one audio clock. A missed video frame may skip a
   * drawing, never an onset. Dry and filtered paths meet at the same cap. */
  sequence(events: readonly number[][], duration: number, delay: number, repeat?: { gap: number; loss: number }) {
    if (!this.enabled || this.muted || document.hidden || this.stream) return
    const ctx = this.context()
    if (!ctx) return
    this.hush()
    const dry = this.signal(ctx, 0)
    const wet = repeat && this.signal(ctx, repeat.loss)
    const first = ctx.currentTime + delay + 0.035
    this.scheduled = true
    events.forEach(([at, ...tones], i) => {
      const span = (events[i + 1]?.[0] ?? duration) - at
      this.tones(ctx, dry, tones, first + at, span * 0.74, span)
      if (repeat && wet) this.tones(ctx, wet, tones, first + duration + repeat.gap + at, span * 0.74, span)
    })
    return () => (ctx.state === 'running' ? ctx.currentTime - first : undefined)
  }
  /** Short original rustle. Broadband grains, shaped by two bands of unequal bandwidth. */
  leaf() {
    if (!this.enabled || this.muted || document.hidden || this.stream) return
    const ctx = this.context()
    if (!ctx) return
    this.hush()
    const length = Math.round(ctx.sampleRate * RUSTLE)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const samples = buffer.getChannelData(0)
    let seed = 33434231
    const unit = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const wind = (t: number) =>
      Math.exp(-(((t - 0.699) / 0.32) ** 2)) +
      0.72 * Math.exp(-(((t - CONTACT) / 0.38) ** 2)) +
      0.38 * Math.exp(-(((t - 2.509) / 0.462) ** 2))
    for (let k = 0; k < length; k++) samples[k] = 0.0029 * wind(k / ctx.sampleRate) * (unit() * 2 - 1)
    for (let i = 0; i < 368; i++) {
      const t = 0.19 + unit() * 3.14
      const start = Math.floor(t * ctx.sampleRate),
        duration = Math.floor((0.008 + 0.084 * unit()) * ctx.sampleRate)
      const gain = 0.013 * wind(t) * unit() ** 1.7
      for (let k = 0; k < duration; k++)
        samples[start + k] += gain * (unit() * 2 - 1) * Math.sin((Math.PI * k) / duration) ** 2
    }
    const source = ctx.createBufferSource(),
      high = ctx.createBiquadFilter(),
      low = ctx.createBiquadFilter()
    this.foliage = source
    source.buffer = buffer
    high.type = 'highpass'
    high.frequency.value = 1030
    high.Q.value = 0.51
    low.type = 'lowpass'
    low.frequency.value = 6860
    low.Q.value = 0.53
    source.connect(high).connect(low).connect(this.signal(ctx, 0))
    source.onended = () => {
      source.disconnect()
      high.disconnect()
      low.disconnect()
      if (this.foliage === source) this.foliage = null
    }
    source.start()
  }
  stopMic() {
    this.stamp++
    window.clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.input?.disconnect()
    this.input = null
  }
  /** Only called from the microphone button. No recorder, feedback path or upload. */
  async hum(began: () => void, hear: (hz: number, level: number) => void, ended: (got: boolean) => void) {
    this.stopMic()
    this.hush()
    const token = this.stamp,
      ctx = this.context()
    if (!ctx || !navigator.mediaDevices?.getUserMedia) {
      ended(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (token !== this.stamp || document.hidden) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      const input = (this.input = ctx.createMediaStreamSource(stream))
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      input.connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      const start = performance.now()
      let got = false
      began()
      const tick = () => {
        if (token !== this.stamp) return
        analyser.getFloatTimeDomainData(samples)
        const voice = humPitch(samples, ctx.sampleRate)
        if (voice) {
          got = true
          hear(voice.hz, voice.level)
        }
        if (performance.now() - start < 4800) this.timer = window.setTimeout(tick, 55)
        else {
          this.stopMic()
          ended(got)
        }
      }
      tick()
    } catch {
      if (token === this.stamp) {
        this.stopMic()
        ended(false)
      }
    }
  }
  dispose() {
    this.stopMic()
    this.hush()
    void this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
