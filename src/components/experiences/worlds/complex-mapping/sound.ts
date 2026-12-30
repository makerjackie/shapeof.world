import { haptic, markWorldContact } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { levelAmbience } from '~/lib/ambient-audio'
import { joinAmbience, loadRecording, tamePeaks } from '~/lib/sound-buffer'
import { isWorldAudioBlocked, isWorldPaused, subscribeWorldAudio } from '~/lib/world-playback'
import rain from './art/rain.m4a?url&no-inline'
import slide from './art/slide.m4a?url&no-inline'
import snip from './art/snip.m4a?url&no-inline'
import unroll from './art/unroll.m4a?url&no-inline'
import snap from './art/snap.m4a?url&no-inline'
import loupe from './art/loupe.m4a?url&no-inline'

const files = { rain, slide, snip, unroll, snap, loupe }
type Clip = keyof typeof files
const contact = {
  loupe: { from: .035, ceiling: .255 },
  snip: { from: .017, ceiling: .204 },
  unroll: { from: .035, ceiling: .24 },
  snap: { from: .005, ceiling: .08 },
}
type Cue = 'snip' | 'through' | 'unroll' | 'snap' | 'loupe'
type Playing = { voice: AudioBufferSourceNode; gain: AudioParam }

/** One continuous, unmodulated rain bed. Only the dry paper follows the hand. */
export function createSound() {
  const music = getSiteBgmController()
  const events = new AbortController()
  const buffers = new Map<Clip,AudioBuffer>()
  const playing = new Set<AudioBufferSourceNode>()
  const seams = new Map<Clip, ReturnType<typeof joinAmbience>>()
  let context: AudioContext | undefined, bed: Playing | undefined, paper: Playing | undefined
  let output: GainNode | undefined, releasePaper = 0
  let awake = false, disposed = false, lastSnip = -1, lastTouch = -1
  const allowed = () => awake && !disposed && !document.hidden && !music.isMuted() && !isWorldAudioBlocked()
  const start = (clip: Clip, level: number, rate: number, loop = false) => {
    const buffer = buffers.get(clip)
    if (!context || !output || !buffer || !allowed() || (!loop && context.state !== 'running')) return
    if (playing.size >= 7) return
    const voice = context.createBufferSource(), volume = context.createGain()
    voice.buffer = buffer
    voice.playbackRate.value = rate
    voice.loop = loop
    volume.gain.value = level
    voice.connect(volume)
    volume.connect(output)
    voice.onended = () => { playing.delete(voice); voice.disconnect(); volume.disconnect() }
    playing.add(voice)
    const seam = seams.get(clip)
    if (seam) Object.assign(voice, seam)
    const offset = clip === 'slide' || clip === 'rain' ? voice.loopStart : contact[clip].from
    voice.start(0, offset)
    if (!loop) markWorldContact()
    return { voice, gain: volume.gain }
  }
  function quiet() {
    window.clearTimeout(releasePaper)
    if (output) output.gain.value = 0
    for (const voice of playing) {
      voice.stop()
      voice.disconnect()
    }
    playing.clear()
    bed = paper = undefined
  }
  function playRoom() {
    if (!allowed() || !context) return
    if (!bed) {
      bed = start('rain', 0, 1, true)
      bed?.gain.linearRampToValueAtTime(.31, context.currentTime + .54)
    }
  }
  async function load(key: Clip) {
    if (!context) return
    const buffer = await loadRecording(context, files[key], events.signal)
    if (!buffer || disposed) return
    if (key === 'rain' || key === 'slide') {
      // Vary the paper with hand velocity, not a loud spot in the loop.
      if (key === 'slide') levelAmbience(buffer, .014, 95)
      seams.set(key, joinAmbience(buffer))
    } else tamePeaks(buffer, contact[key].ceiling)
    buffers.set(key, buffer)
    if (key === 'rain') playRoom()
  }
  function sync() {
    if (music.isActive()) music.yieldPlayback()
    if (!allowed()) { quiet(); return }
    if (!context) {
      if (typeof AudioContext === 'undefined') return
      try { context = new AudioContext({ latencyHint: 'interactive' }) } catch { return }
      output = context.createGain()
      output.connect(context.destination)
      for (const key of Object.keys(files) as Clip[]) void load(key)
    }
    if (output) output.gain.value = 1
    if (context.state !== 'running') void context.resume().catch(() => {})
    playRoom()
  }
  function wake(event: Event) {
    if (!event.isTrusted) return
    if (awake && context?.state === 'running') return
    awake = true
    sync()
  }
  const opt = { capture: true, signal: events.signal }
  window.addEventListener('pointerdown', wake, opt)
  window.addEventListener('pointerup', wake, opt)
  window.addEventListener('keydown', wake, opt)
  document.addEventListener('visibilitychange', sync, opt)
  const unsubscribe = music.subscribe(sync)
  const detach = subscribeWorldAudio(sync)

  function hit(cue: Cue) {
    if (disposed || document.hidden || isWorldPaused()) return
    if (cue === 'through') haptic('tick', .72)
    if (cue === 'snap') haptic('tap', .76)
    if (cue === 'loupe') haptic('tap', .48)
    if (!allowed() || !context) return
    const now = context.currentTime
    if (cue === 'snip' || cue === 'through') {
      if (now - lastSnip < .084) return
      lastSnip = now
      start('snip', cue === 'through' ? 2.04 : 1.79, 1.12 + .095 * Math.sin(19 * now))
    } else if (cue === 'loupe') start(cue, 1.48, 1.05)
    else if (cue === 'unroll') start(cue, 1.5, .96)
    else start(cue, 4.74, .89)
  }
  function brush(speed: number) {
    if (!allowed() || !context || speed < .003) return
    const t = context.currentTime
    if (t - lastTouch < .027) return
    lastTouch = t
    if (!paper) paper = start('slide', 0, 1, true)
    if (!paper) return
    const value = Math.min(1, speed * .47)
    paper.voice.playbackRate.setTargetAtTime(.72 + .42 * value, t, .05)
    paper.gain.cancelScheduledValues(t)
    paper.gain.setTargetAtTime(.178 + .595 * value, t, .022)
    paper.gain.setTargetAtTime(0, t + .052, .04)
    window.clearTimeout(releasePaper)
    releasePaper = window.setTimeout(() => {
      paper?.voice.stop()
      paper = undefined
    }, 360)
  }

  return { hit, brush, dispose() {
    disposed = true
    events.abort()
    detach()
    unsubscribe()
    quiet()
    buffers.clear()
    void context?.close().catch(() => {})
  } }
}
