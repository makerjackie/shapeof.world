import type { Beat, Frame } from './lens'

type Cue = 'pick' | 'cut' | 'focus' | 'jump' | 'effort' | 'seek' | 'mark' | 'found'
type Sound = 'rim' | 'drip' | 'pump' | 'wash' | 'brush' | 'grain'

const TAU = Math.PI * 2
const seconds: Record<Sound, number> = {
  rim: .26, drip: .135, pump: .205, wash: .78, brush: .24, grain: .068,
}

/** Short original Foley impulses. The rim has three inharmonic modes, the drop
 * a rapidly shrinking air pocket. All of them get a little filtered noise. */
function impulse(context: AudioContext, kind: Sound) {
  const hz = Math.min(48000, context.sampleRate)
  const buffer = context.createBuffer(1, Math.ceil(hz * seconds[kind]), hz)
  const channel = buffer.getChannelData(0)
  const filter = (f: number) => 1 - Math.exp(-TAU * f / hz)
  const kLow = filter(155), kMid = filter(690), kAir = filter(4100)
  let low = 0, mid = 0, air = 0
  for (let i = 0; i < channel.length; i++) {
    const t = i / hz, u = i / channel.length, a = TAU * t
    const noise = Math.random() * 2 - 1
    low += (noise - low) * kLow
    mid += (noise - mid) * kMid
    air += (noise - air) * kAir
    const grit = air - mid, body = mid - low
    let s = 0
    switch (kind) {
      case 'rim':
        s = .19 * Math.sin(2013 * a) * Math.exp(-21 * t)
          + .10 * (Math.sin(3449 * a) + Math.sin(4532 * a)) * Math.exp(-48 * t)
          + (grit + 2 * body) * Math.exp(-143 * t)
        break
      case 'drip':
        s = (.46 * Math.sin(a * (446 + t * 2560)) + .16 * Math.sin(a * (874 + t * 2740))
          + 1.2 * body) * Math.exp(-39 * t) + grit * Math.exp(-127 * t)
        break
      case 'pump':
        s = (Math.sin(a * (72 + 50 * Math.exp(-33 * t))) + .35 * Math.sin(a * 162)
          + 1.6 * low + .45 * body) * Math.min(1, t * 68) * Math.exp(-26 * t)
        break
      case 'wash':
        s = (1.66 * low + .76 * body + .125 * grit) * Math.sin(Math.PI * Math.pow(u, .67)) ** 2
        break
      case 'brush':
        s = (body + .39 * grit) * Math.sin(Math.PI * u) ** 2
        break
      case 'grain':
        s = (body + .85 * grit + .45 * Math.sin(a * 739)) * Math.exp(-95 * t)
        break
    }
    channel[i] = s * Math.min(1, i / (hz * .002), (channel.length - 1 - i) / (hz * .008))
  }
  return buffer
}

// All sounds are one-shots. Watching the model, including its breathing and
// circulation cycles, must never trigger a sound on a timer.
function createMix(c: AudioContext) {
  const output = c.createGain()
  output.gain.value = .77
  output.connect(c.destination)
  const clips = new Map<Sound, AudioBuffer>(), voices = new Set<AudioBufferSourceNode>()
  function hit(sound: Sound, volume: number, rate = 1) {
    if (voices.size >= 6) return
    let clip = clips.get(sound)
    if (!clip) {
      clip = impulse(c, sound)
      clips.set(sound, clip)
    }
    const voice = c.createBufferSource(), level = c.createGain()
    voice.buffer = clip
    voice.playbackRate.value = rate * (.96 + Math.random() * .08)
    level.gain.value = volume
    voice.connect(level).connect(output)
    voice.onended = () => { voice.disconnect(); level.disconnect(); voices.delete(voice) }
    voices.add(voice)
    voice.start()
  }

  function quiet() {
    for (const voice of voices) {
      voice.stop()
      voice.disconnect()
    }
    voices.clear()
  }

  let lastCue = -1
  function cue(name: Cue, current: Beat) {
    if (name !== 'mark' && name !== 'found' && c.currentTime - lastCue < (name === 'seek' ? .095 : .035)) return
    lastCue = c.currentTime
    switch (name) {
      case 'mark': hit('grain', .19, .8); break
      case 'found': hit('drip', .23, 1.55); break
      case 'pick':
        if (current === 'meal') hit('rim', .26)
        else hit('drip', .19, 1.6)
        break
      case 'cut': hit('brush', .25, .7); break
      case 'focus': hit('grain', .18); break
      case 'jump': hit('wash', .235); break
      case 'effort': hit('pump', .27, 1.28); break
      case 'seek': hit('grain', .13, .74); break
    }
  }

  return {
    c, quiet, cue,
    close() {
      quiet()
      output.disconnect()
      void c.close().catch(() => {})
    },
  }
}

/** Call enable(true) in a trusted pointer or keyboard gesture. Let the site's
 * AudioContext guard own global playback and mute. Never open audio on load. */
export function makeFoley() {
  let mix: ReturnType<typeof createMix> | undefined
  let hidden = false, enabled = false, current: Beat = 'meal'

  function sync() {
    if (!mix) return
    if (hidden || !enabled) {
      mix.quiet()
      void mix.c.suspend().catch(() => {})
    } else void mix.c.resume().catch(() => {})
  }

  return {
    enable(on: boolean) {
      enabled = on
      if (!mix && enabled && !hidden && typeof AudioContext !== 'undefined') {
        let context: AudioContext | undefined
        try {
          context = new AudioContext({ latencyHint: 'interactive' })
          mix = createMix(context)
        } catch {
          // Audio is optional on devices with no free output or context slots.
          void context?.close().catch(() => {})
        }
      }
      sync()
    },
    hide(suspended: boolean) {
      hidden = suspended
      sync()
    },
    update(f: Frame) {
      current = f.beat
    },
    stop() { mix?.quiet() },
    cue(name: Cue) {
      if (name === 'jump' || name === 'mark' || name === 'found') mix?.quiet()
      if (enabled && !hidden) mix?.cue(name, current)
    },
    dispose() {
      enabled = false
      mix?.close()
      mix = undefined
    },
  }
}
