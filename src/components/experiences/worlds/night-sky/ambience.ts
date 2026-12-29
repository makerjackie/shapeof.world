import { useEffect, useRef, type RefObject } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'

/** Build two channels of wind and short insect calls. No samples, sequencer,
 * periodic UI timers or animation frames. Use a slow fade after a gesture. */
export function outdoors(sampleRate: number, duration: number, seed = 5129) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const length = Math.round(duration * sampleRate)
  const channels = [new Float32Array(length), new Float32Array(length)]
  for (const samples of channels) {
    let leaf = 0,
      wind = 0,
      rumble = 0,
      gust = 0
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate
      const noise = 2 * random() - 1
      gust += 0.00042 * (noise - gust)
      leaf += 0.56 * (noise - leaf)
      wind += 0.071 * (noise - wind)
      rumble += 0.013 * (noise - rumble)
      const amplitude = 0.7 + 0.21 * Math.sin(1.37 * t) + 0.096 * Math.sin(3.54 * t) + 5 * gust
      samples[i] = (0.005 * (leaf - wind) + 0.072 * (wind - rumble)) * amplitude
    }
  }
  for (const [center, level, pan] of [
    [4130, 0.008, 0.23],
    [3260, 0.004, 0.76],
    [4860, 0.003, 0.44],
  ]) {
    let phase = 0
    for (let t = 0.27 + random(); t < duration - 0.35; t += 0.39 + random() ** 2 * 1.85) {
      const f = center * (1 + random() * 0.011),
        group = 2 + Math.floor(random() * 4)
      const gain = level * (0.54 + 0.46 * random())
      for (let j = 0; j < group; j++) {
        const start = Math.round((t + j * 0.037) * sampleRate)
        const n = Math.round((0.014 + random() * 0.012) * sampleRate)
        for (let i = 0; i < n && start + i < length; i++) {
          const q = i / n
          phase += (2 * Math.PI * f * (1 + 0.01 * q + 0.003 * random())) / sampleRate
          const wave = gain * Math.sin(phase) * Math.sin(Math.PI * q) ** 1.8
          channels[0][start + i] += wave * (1 - pan)
          channels[1][start + i] += wave * pan
        }
      }
    }
  }
  for (let i = 0; i < length; i++) {
    const edge = Math.min(1, i / (0.22 * sampleRate), (length - 1 - i) / (0.22 * sampleRate))
    for (const track of channels) track[i] *= edge
  }
  return channels
}

export function useAmbience(canvas: RefObject<HTMLCanvasElement | null>, night: boolean) {
  const { muted } = useSiteBgm()
  const startAudio = useRef<(() => void) | undefined>(undefined)
  const previouslyMuted = useRef(muted)
  const audio = useRef<{ ctx: AudioContext; out: GainNode; wind: AudioBufferSourceNode } | undefined>(undefined)
  const state = useRef({ muted, night })
  state.current = { muted, night }
  const sync = () => {
    const current = audio.current
    if (!current) return
    const { ctx, out } = current
    if (document.hidden || state.current.muted) {
      out.gain.cancelScheduledValues(ctx.currentTime)
      out.gain.setValueAtTime(0, ctx.currentTime)
      void ctx.suspend().catch(() => {})
      return
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    out.gain.setTargetAtTime(state.current.night ? 0.78 : 0.19, ctx.currentTime, 0.86)
  }
  useEffect(() => {
    const start = () => {
      if (document.hidden || !window.AudioContext) return
      if (!audio.current && !state.current.muted) {
        try {
          const ctx = new AudioContext(),
            out = ctx.createGain()
          out.gain.value = 0
          out.connect(ctx.destination)
          const rate = 22050,
            tracks = outdoors(rate, 19.73)
          const buffer = ctx.createBuffer(2, tracks[0].length, rate)
          tracks.forEach((track, i) => buffer.getChannelData(i).set(track))
          const wind = ctx.createBufferSource()
          wind.buffer = buffer
          wind.loop = true
          wind.connect(out)
          wind.start()
          audio.current = { ctx, out, wind }
        } catch {
          return
        }
      }
      sync()
    }
    startAudio.current = start
    const stage = canvas.current?.parentElement
    stage?.addEventListener('pointerdown', start)
    stage?.addEventListener('keydown', start)
    document.addEventListener('visibilitychange', sync)
    return () => {
      startAudio.current = undefined
      stage?.removeEventListener('pointerdown', start)
      stage?.removeEventListener('keydown', start)
      document.removeEventListener('visibilitychange', sync)
      if (audio.current) {
        audio.current.wind.stop()
        void audio.current.ctx.close().catch(() => {})
        audio.current = undefined
      }
    }
  }, [canvas])
  useEffect(() => {
    if (!muted && previouslyMuted.current) startAudio.current?.()
    else sync()
    previouslyMuted.current = muted
  }, [muted, night])
}
