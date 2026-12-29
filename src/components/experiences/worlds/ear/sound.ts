import { clamp } from './model'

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
    if (muted) this.hush()
  }
  hush() {
    const t = this.ctx?.currentTime ?? 0
    for (const { gain, osc } of this.voices) {
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0, t, 0.008)
      osc.stop(t + 0.06)
    }
    this.voices = []
  }
  play(hz: readonly number[], seconds = 1.36, drag = false) {
    if (this.muted || document.hidden || this.stream) return
    const ctx = this.context()
    if (!ctx) return
    const now = ctx.currentTime
    if (drag && hz.length === 1 && this.voices.length === 1) {
      const { osc, gain } = this.voices[0]
      osc.frequency.setTargetAtTime(hz[0], now, 0.012)
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(levelFor(hz[0]), now, 0.012)
      gain.gain.setTargetAtTime(0, now + seconds, 0.055)
      osc.stop(now + seconds + 0.4)
      return
    }
    this.hush()
    for (const f of hz) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      osc.frequency.value = f
      gain.gain.value = 0
      gain.gain.setTargetAtTime(levelFor(f) / hz.length, now, 0.012)
      gain.gain.setTargetAtTime(0, now + seconds, 0.075)
      osc.connect(gain).connect(ctx.destination)
      const voice = { osc, gain }
      this.voices.push(voice)
      osc.onended = () => {
        osc.disconnect()
        gain.disconnect()
        this.voices = this.voices.filter((v) => v !== voice)
      }
      osc.start()
      osc.stop(now + seconds + 0.5)
    }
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
