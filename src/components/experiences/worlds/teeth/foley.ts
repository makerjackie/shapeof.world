import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

// Duration (ms), minimum retrigger interval (ms), peak amplitude.
// Two overlapping grains blend into a continuous brush as the section moves.
const cues = {
  zoom: [480, 350, 0.079],
  slice: [196, 86, 0.067],
  enamel: [122, 95, 0.134],
  dentin: [104, 95, 0.136],
  pulp: [172, 110, 0.137],
  root: [116, 95, 0.148],
  decay: [175, 118, 0.107],
  fill: [184, 148, 0.15],
  clean: [302, 210, 0.086],
  seal: [206, 165, 0.139],
  crown: [175, 150, 0.158],
  implant: [250, 177, 0.143],
  bite: [110, 140, 0.151],
} as const

export type FoleyCue = keyof typeof cues
export type PlayFoley = (cue: FoleyCue, strength?: number) => void

/** Original non-musical effects, generated once per cue. No recordings or network requests. */
function render(context: AudioContext, cue: FoleyCue, grain = 0) {
  const [ms, , peak] = cues[cue]
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil((ms * rate) / 1000), rate)
  const samples = buffer.getChannelData(0)
  const tau = 2 * Math.PI
  let seed = 3157 + 997 * grain

  // A short impact excites two inharmonic modes. Harder surfaces ring a little longer.
  function tap(at: number, hz: number, decay: number, level: number, hardness: number) {
    const offset = Math.round((at * rate) / 1000)
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / rate
      const d = (t * 1000) / decay
      const phase = tau * hz * t
      const body = Math.sin(phase) + hardness * Math.sin(2.37 * phase) * Math.exp(-1.1 * d)
      samples[i] += level * body * Math.exp(-d) * (1 - Math.exp(-t * 1500))
    }
  }

  // Swept, band-limited friction. A smooth window also keeps stops and direction changes quiet.
  function brush(at: number, length: number, from: number, to: number, level: number) {
    const offset = Math.round((at * rate) / 1000)
    const size = Math.round((length * rate) / 1000)
    let low = 0,
      base = 0,
      smooth = 0
    for (let i = 0; i < size && offset + i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const u = i / size
      const filter = 1 - Math.exp((-tau * (from + u * (to - from))) / rate)
      low += filter * (seed / 2147483648 - 1 - low)
      base += filter * 0.29 * (low - base)
      smooth += Math.min(1, filter * 1.7) * (low - base - smooth)
      const window = Math.sin(Math.PI * u)
      samples[offset + i] += smooth * level * (cue === 'slice' ? window : window * window)
    }
  }

  switch (cue) {
    case 'zoom':
      brush(0, 480, 230, 1070, 1)
      brush(100, 351, 670, 120, 2.4)
      break
    case 'slice':
      brush(0, 196, 880, 930, 0.88)
      brush(0, 196, 380, 420, 1.33)
      break
    case 'enamel':
      tap(0, 939, 18, 1, 0.47)
      brush(0, 15, 2410, 1200, 0.9)
      break
    case 'dentin':
      tap(0, 501, 13, 1, 0.27)
      brush(0, 28, 1330, 490, 1.26)
      break
    case 'pulp':
      tap(0, 185, 20, 1, 0.08)
      tap(56, 285, 13, 0.37, 0.1)
      brush(0, 91, 520, 230, 0.8)
      break
    case 'root':
      tap(0, 262, 14, 1, 0.27)
      brush(0, 48, 850, 270, 1.54)
      break
    case 'decay':
      brush(0, 175, 1750, 430, 1.25)
      tap(20, 701, 8, 0.45, 0.4)
      tap(53, 437, 6, 0.36, 0.4)
      tap(79, 277, 12, 0.62, 0.18)
      break
    case 'fill':
      brush(0, 90, 1130, 290, 1.3)
      tap(59, 353, 15, 1, 0.16)
      tap(64, 802, 9, 0.47, 0.37)
      break
    case 'clean':
      brush(0, 170, 550, 1730, 0.8)
      brush(87, 215, 1150, 395, 1.2)
      break
    case 'seal':
      brush(0, 147, 710, 240, 1.8)
      tap(97, 225, 15, 1, 0.28)
      break
    case 'crown':
      tap(0, 342, 15, 0.73, 0.2)
      tap(8, 1124, 22, 0.76, 0.32)
      brush(0, 28, 2200, 1170, 0.52)
      break
    case 'implant':
      tap(0, 1163, 9, 0.36, 0.45)
      tap(41, 1091, 12, 0.64, 0.56)
      brush(15, 101, 1780, 690, 0.79)
      tap(103, 462, 17, 1, 0.54)
      break
    case 'bite':
      tap(0, 532, 10, 1, 0.27)
      tap(5, 862, 8, 0.52, 0.22)
      tap(13, 291, 12, 0.58, 0.19)
      brush(0, 37, 1800, 610, 1.16)
      break
  }

  let max = 0
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= Math.min(1, (samples.length - i - 1) / (0.006 * rate))
    max = Math.max(max, Math.abs(samples[i]))
  }
  const scale = peak / Math.max(max, 0.001)
  for (let i = 0; i < samples.length; i++) samples[i] *= scale
  return buffer
}

function blocked() {
  return document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted()
}

class Foley {
  private context?: AudioContext
  private buffers = new Map<string, AudioBuffer>()
  private grain = 0
  private last = new Map<FoleyCue, number>()
  private voices = new Map<AudioBufferSourceNode, GainNode>()
  private pending?: { cue: FoleyCue; strength: number; at: number }

  wake = (event: Event) => {
    if (!event.isTrusted || blocked() || typeof AudioContext === 'undefined') return
    try {
      const context = (this.context ??= new AudioContext({ latencyHint: 'interactive' }))
      if (context.state === 'running') return
      void context
        .resume()
        .then(() => {
          if (context !== this.context || !this.pending) return
          const { cue, strength, at } = this.pending
          this.pending = undefined
          if (performance.now() - at < 150) this.play(cue, strength)
        })
        .catch(() => {})
    } catch {
      // The rest of the exhibit still works if a browser denies audio output.
    }
  }

  play: PlayFoley = (cue, strength = 1) => {
    if (cue === 'bite' || cue === 'crown' || cue === 'implant') haptic('tap', strength)
    const context = this.context
    if (!context || blocked() || !Number.isFinite(strength) || strength <= 0) return
    if (context.state !== 'running') {
      // One key press can unlock audio and advance a step in the same event.
      this.pending = { cue, strength, at: performance.now() }
      return
    }
    const now = context.currentTime * 1000
    if (this.voices.size >= 4 || now - (this.last.get(cue) ?? -Infinity) < cues[cue][1]) return
    this.last.set(cue, now)
    // A single repeated sample would imprint a regular flutter on slow drags.
    const grain = cue === 'slice' ? this.grain++ % 5 : 0
    const key = cue + grain
    let buffer = this.buffers.get(key)
    if (!buffer) {
      buffer = render(context, cue, grain)
      this.buffers.set(key, buffer)
    }
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = Math.min(1, strength)
    source.buffer = buffer
    source.playbackRate.value = 0.965 + 0.07 * Math.random()
    source.connect(gain).connect(context.destination)
    source.onended = () => this.release(source)
    this.voices.set(source, gain)
    source.start()
  }

  private release(source: AudioBufferSourceNode) {
    source.onended = null
    source.disconnect()
    this.voices.get(source)?.disconnect()
    this.voices.delete(source)
  }

  stop = () => {
    this.pending = undefined
    this.last.clear()
    for (const source of this.voices.keys()) {
      source.stop()
      this.release(source)
    }
  }

  close = () => {
    this.stop()
    void this.context?.close().catch(() => {})
    this.context = undefined
    this.buffers.clear()
  }
}

export function useFoley() {
  const [player] = useState(() => new Foley())
  const { muted, toggleMuted } = useSiteBgm()
  useEffect(() => {
    const site = getSiteBgmController()
    const unsubscribe = site.subscribe(() => {
      if (site.isMuted()) player.close()
    })
    const off = subscribeWorldPlayback({ onPause: player.stop })
    const hide = () => {
      if (document.hidden) player.stop()
    }
    const events = ['pointerdown', 'pointerup', 'keydown']
    for (const event of events) window.addEventListener(event, player.wake, true)
    // The shared speaker changes the preference in its click handler, after pointerup.
    window.addEventListener('click', player.wake)
    document.addEventListener('visibilitychange', hide)
    return () => {
      off()
      unsubscribe()
      window.removeEventListener('click', player.wake)
      for (const event of events) window.removeEventListener(event, player.wake, true)
      document.removeEventListener('visibilitychange', hide)
      player.close()
    }
  }, [player])
  return { play: player.play, silence: player.stop, sound: !muted, toggle: toggleMuted }
}
