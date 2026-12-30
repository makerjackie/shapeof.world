/**
 * For short, stationary water and engine noise only. Return through the
 * material backwards, with equal-power overlaps at both turns. This avoids
 * another identical swell every eight seconds and keeps stereo phase intact.
 * Apply levelAmbience to the result before handing it to the audio thread.
 */
export function extendNoiseLoop(context: BaseAudioContext, source: AudioBuffer) {
  const { sampleRate, length, numberOfChannels } = source
  const overlap = Math.min(Math.round(.32 * sampleRate), Math.floor(length / 4))
  const half = length - overlap
  const out = context.createBuffer(numberOfChannels, 2 * half, sampleRate)
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const data = source.getChannelData(ch), next = out.getChannelData(ch)
    for (let i = 0; i < half; i++) {
      next[i] = data[i]
      next[half + i] = data[length - i - 1]
    }
    for (let i = 0; i < overlap; i++) {
      const u = i / overlap, a = Math.sqrt(1 - u), b = Math.sqrt(u)
      next[i] = data[overlap - i - 1] * a + next[i] * b
      next[half + i] = data[half + i] * a + next[half + i] * b
    }
  }
  return out
}

/** Make a continuous bed from a noise recording, never from speech, music or
 * impacts. Work once on the decoded samples. Both channels get the same
 * smoothly interpolated gain, including across the wrap. */
export function levelAmbience(buffer: AudioBuffer, rms = .003, highpass = 65) {
  const { length, sampleRate, numberOfChannels } = buffer
  const tracks = Array.from({ length: numberOfChannels }, (_, i) => buffer.getChannelData(i))
  const blocks = Math.max(1, Math.round(24 * length / sampleRate))
  const gain = new Float64Array(blocks)
  const width = length / blocks
  const pole = 1 - Math.exp(-2 * Math.PI * highpass / sampleRate)

  for (const data of tracks) {
    // Reject DC and sub-bass. Warm the filter with the end of this same loop.
    let bass = 0
    for (let i = Math.max(0, length - Math.ceil(sampleRate * .05)); i < length; i++) bass += pole * (data[i] - bass)
    for (let i = 0; i < length; i++) {
      bass += pole * (data[i] - bass)
      const x = data[i] - bass
      data[i] = x
      gain[Math.floor(i / width)] += x * x
    }
  }
  for (let k = 0; k < blocks; k++) {
    const level = Math.sqrt(gain[k] / (width * numberOfChannels))
    // Never turn a gap or a quiet tail into a burst of amplified hiss.
    gain[k] = Math.min(1, rms / Math.max(level, 1e-8))
  }
  for (const data of tracks) {
    let mean = 0
    for (let i = 0; i < length; i++) {
      const u = i / width - .5, k = Math.floor(u)
      const a = gain[k < 0 ? blocks - 1 : k], b = gain[k + 1 === blocks ? 0 : k + 1]
      data[i] *= a + (b - a) * (u - k)
      mean += data[i]
    }
    mean /= length
    for (let i = 0; i < length; i++) data[i] -= mean
  }
  // A single raindrop near a quiet block must not inherit its full gain.
  // Link the ceiling across channels, and join at zero even after decoding.
  const ceiling = rms * 5
  for (let i = 0; i < length; i++) {
    let peak = 0
    for (let ch = 0; ch < tracks.length; ch++) peak = Math.max(peak, Math.abs(tracks[ch][i]))
    if (peak <= ceiling && i >= 12 && i < length - 12) continue
    const scale = Math.min(1, i / 12, (length - 1 - i) / 12, ceiling / Math.max(peak, 1e-8))
    for (let ch = 0; ch < tracks.length; ch++) tracks[ch][i] *= scale
  }
  return buffer
}

/**
 * White noise for continuous filtered layers. At 16 kHz a stereo buffer can
 * run longer than a breathing cycle without allocating multiple full-rate
 * copies. Match the original in-band power density, not per-sample power.
 */
export function noiseBuffer(context: BaseAudioContext, seed: number, channels = 2, referenceRate = 48000) {
  const rate = 16000, length = Math.round(rate * 16.73)
  const buffer = context.createBuffer(channels, length, rate)
  const scale = Math.sqrt(rate / referenceRate)
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      data[i] = (seed / 2147483648 - 1) * scale * Math.min(1, i / 8, (length - 1 - i) / 8)
    }
  }
  return buffer
}

/** Two independent, stationary bands of outdoor air. No LFO, tonal layer
 * or fade to silence between repeats. A few edge samples meet at zero. */
export function airSamples(rate: number, length: number, seed: number, cutoff = 1450) {
  const values = new Float32Array(length)
  const fast = 1 - Math.exp(-2 * Math.PI * cutoff / rate)
  const slow = 1 - Math.exp(-2 * Math.PI * 155 / rate)
  let high = 0, low = 0
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    high += fast * (seed / 2147483648 - 1 - high)
    low += slow * (high - low)
    values[i] = (high - low) * .016 * Math.min(1, i / 8, (length - 1 - i) / 8)
  }
  values[0] = values[length - 1] = 0
  return values
}

export function airBuffer(context: BaseAudioContext, cutoff: number) {
  const rate = 16000, length = Math.round(rate * 14.73)
  const buffer = context.createBuffer(2, length, rate)
  for (let channel = 0; channel < 2; channel++) {
    buffer.getChannelData(channel).set(airSamples(rate, length, 6703 + channel, cutoff))
  }
  return buffer
}

/** A gesture-unlocked output. A silent scene allocates no looping sources. */
export class SceneAudio {
  protected context: AudioContext | null = null
  protected master: GainNode | null = null
  protected on = false
  private closed = false
  private air?: GainNode
  private level = 0

  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) {
      const c = this.context = new window.AudioContext()
      this.master = c.createGain()
      this.master.gain.value = 0
      this.master.connect(c.destination)
    }
    void this.context.resume().catch(() => {})
    this.setOn(true)
  }

  setOn(on: boolean) {
    if (!this.context || !this.master || this.on === on) return
    this.on = on
    const t = this.context.currentTime, gain = this.master.gain
    gain.cancelScheduledValues(t)
    if (on) gain.setTargetAtTime(.5, t, .02)
    else gain.setValueAtTime(0, t)
  }

  protected wind(level: number, cutoff: number) {
    const c = this.context
    if (!c || !this.master || this.level === level) return
    if (!this.air) {
      const source = c.createBufferSource()
      source.buffer = airBuffer(c, cutoff)
      source.loop = true
      this.air = c.createGain()
      this.air.gain.value = 0
      source.connect(this.air).connect(this.master)
      source.start()
    }
    this.level = level
    this.air.gain.setTargetAtTime(level, c.currentTime, .16)
  }

  get report() {
    return { state: this.context?.state ?? 'none', on: this.on, wind: this.air?.gain.value ?? 0 }
  }

  dispose() {
    this.closed = true
    this.setOn(false)
    this.master?.disconnect()
    void this.context?.close().catch(() => {})
    this.context = null
    this.master = null
    this.air = undefined
  }
}
