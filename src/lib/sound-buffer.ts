/** Decode once after a gesture. A slow network or decoder may still finish
 * after the scene has gone away. Never pass that buffer to the mixer. */
export async function loadRecording(ctx: AudioContext, url: string, parent: AbortSignal) {
  if (parent.aborted) return
  const controller = new AbortController()
  const abort = () => controller.abort()
  parent.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 4500)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok || controller.signal.aborted) return
    const bytes = await response.arrayBuffer()
    if (controller.signal.aborted) return
    const buffer = await ctx.decodeAudioData(bytes)
    if (!controller.signal.aborted && ctx.state !== 'closed') return buffer
  } catch { /* The picture remains usable without the file or codec. */ }
  finally { clearTimeout(timer); parent.removeEventListener('abort', abort) }
}

/** Tame sharp peaks in a short contact before setting its playback gain.
 * Look ahead on decoded samples so there is no extra delay on the hand.
 * Link channels and leave the natural decay alone. */
export function tamePeaks(buffer: AudioBuffer, ceiling: number, from = 0, to = buffer.duration) {
  const { sampleRate, numberOfChannels } = buffer
  const start = Math.max(0, Math.round(from * sampleRate))
  const end = Math.min(buffer.length, Math.round(to * sampleRate))
  if (end <= start) return
  const channels = Array.from({ length: numberOfChannels }, (_, c) => buffer.getChannelData(c))
  const release = 1 - Math.exp(-1 / (.0035 * sampleRate))
  const attack = 1 - Math.exp(-1 / (.00042 * sampleRate))
  const envelope = new Float32Array(end - start)
  let gain = 1
  for (let i = start; i < end; i++) {
    let peak = 1e-8
    for (const channel of channels) peak = Math.max(peak, Math.abs(channel[i]))
    gain = Math.min(gain + (1 - gain) * release, ceiling / peak)
    envelope[i - start] = gain
  }
  for (let i = end - 1; i >= start; i--) {
    gain = Math.min(envelope[i - start], gain + (1 - gain) * attack)
    for (const channel of channels) channel[i] *= gain
  }
}

/** A room tone with no edit handles. Blend across a short interior cut so
 * AAC padding at either end can never become a pause or a click. */
export function joinAmbience(buffer: AudioBuffer) {
  const n = Math.min(Math.round(.025 * buffer.sampleRate), Math.floor(buffer.length / 4))
  const end = buffer.length - n
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) {
      const j = end - n + i, f = i / n
      samples[j] = samples[j] * Math.sqrt(1 - f) + samples[n + i] * Math.sqrt(f)
    }
  }
  return { loopStart: 2 * n / buffer.sampleRate, loopEnd: end / buffer.sampleRate }
}
