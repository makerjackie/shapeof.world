import { getSiteBgmController, SITE_BGM_VOLUME } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { part, cutterRate } from './drive'
import type { Cue, Journey } from './journey'

const audio = import.meta.glob<string>('./sound/*.m4a', { eager: true, query: '?url', import: 'default' })
// Handles stay on both sides of the crossfade to avoid codec delay at a wrap.
const period = { birds: 10, steam: 2.7, grind: 7.8, pump: 3.4 } as const
type Bed = keyof typeof period
type Track = Bed | Cue
type Passage = 'fracture' | 'train'
const level = { gravel: 0.84, land: 0.89, latch: 0.679, fracture: 0.97, bowl: 0.457, train: 0.819 }
type Voice = { node: AudioBufferSourceNode; volume: GainNode }

export class Foley {
  private context?: AudioContext
  private bus?: GainNode
  private data = new Map<Track, AudioBuffer>()
  private pending = new Set<Track>()
  private waiting = new Map<Cue, { at: number; rate: number }>()
  private voices = new Set<Voice>()
  private loops = new Map<Bed, Voice>()
  private targets = new Map<Bed, [number, number]>()
  private site = getSiteBgmController()
  private off: () => void
  private stop = new AbortController()
  private launched = false
  private initial = true
  private passage?: Passage
  private offset = 0
  private active?: Voice
  constructor() {
    const { signal } = this.stop
    const unsubscribe = this.site.subscribe(this.sync)
    const playback = subscribeWorldPlayback({ onPause: this.quiet, onResume: this.sync })
    this.off = () => {
      unsubscribe()
      playback()
    }
    for (const name of ['pointerdown', 'pointerup', 'keydown'])
      window.addEventListener(name, this.unlock, { signal, capture: true })
    document.addEventListener('visibilitychange', this.sync, { signal })
    window.addEventListener('pagehide', this.quiet, { signal })
    window.addEventListener('pageshow', this.sync, { signal })
  }
  private allowed() {
    return (
      !this.stop.signal.aborted && !document.hidden && !isWorldPaused() && !isWorldAudioMuted() && !this.site.isMuted()
    )
  }
  private unlock = (e: Event) => {
    if (!e.isTrusted) return
    this.launched = true
    this.sync()
  }
  private sync = () => {
    if (!this.allowed()) {
      this.quiet()
      return
    }
    if (!this.launched || typeof AudioContext === 'undefined') return
    try {
      if (!this.context) {
        this.context = new AudioContext({ latencyHint: 'interactive' })
        this.bus = this.context.createGain()
        this.bus.gain.value = SITE_BGM_VOLUME
        this.bus.connect(this.context.destination)
      }
    } catch {
      return
    }
    const c = this.context
    if (c.state === 'running') this.restore()
    else
      void c
        .resume()
        .then(() => this.restore())
        .catch(() => {})
  }
  private restore() {
    if (!this.allowed() || this.context?.state !== 'running') return
    for (const [name, [gain, rate]] of this.targets) this.bed(name, gain, rate)
    for (const name of [
      'bowl',
      'grind',
      'birds',
      'steam',
      'gravel',
      'pump',
      'land',
      'latch',
      'train',
      'fracture',
    ] as Track[])
      this.fetch(name)
    this.resumePassage()
    for (const name of this.waiting.keys()) this.flush(name)
  }
  private fetch(name: Track) {
    const c = this.context
    if (!c || this.data.has(name) || this.pending.has(name)) return
    this.pending.add(name)
    void fetch(audio['./sound/' + name + '.m4a'], { signal: this.stop.signal })
      .then((res) => res.arrayBuffer())
      .then((raw) => c.decodeAudioData(raw))
      .then((b) => {
        if (c !== this.context) return
        this.data.set(name, b)
        if (!this.allowed()) return
        if (name in period) {
          const bed = name as Bed
          const wish = this.targets.get(bed)
          if (wish) this.bed(bed, ...wish)
        }
        if (!(name in period)) this.flush(name as Cue)
        if (name === 'bowl' && this.initial && (this.targets.get('steam')?.[0] ?? 0) > 0.015) this.play('bowl')
        if (name === this.passage) this.resumePassage(true)
      })
      .catch(() => {
        // A missing codec must never stop the machine or cause per-frame retries.
      })
  }
  private start(name: Track, gain: number, rate: number, offset = 0) {
    const c = this.context,
      buffer = this.data.get(name)
    if (!c || !this.bus || c.state !== 'running' || !buffer || !this.allowed()) return
    const node = c.createBufferSource(),
      volume = c.createGain()
    const v = { node, volume }
    node.buffer = buffer
    node.playbackRate.value = rate
    if (name in period) {
      node.loop = true
      node.loopStart = 0.128
      node.loopEnd = 0.128 + period[name as Bed]
      offset = 0.128
    }
    volume.gain.value = gain
    node.connect(volume).connect(this.bus)
    this.voices.add(v)
    node.onended = () => {
      if (this.active === v) this.active = undefined
      this.voices.delete(v)
      node.disconnect()
      volume.disconnect()
    }
    node.start(0, offset)
    return v
  }
  // The wall cracking and the train passing each span several seconds.
  // Resuming a pause, a mute or a slow first decode uses the film clock.
  private resumePassage(firstDecode = false) {
    const clip = this.passage
    if (clip && !this.active && this.launched && this.allowed()) {
      // Keep the first sharp impact on a cold link close to the start.
      const onset = firstDecode && clip === 'fracture' && this.offset < 0.29
      this.active = this.start(clip, level[clip], 1, onset ? Math.min(this.offset, 0.08) : this.offset)
    }
  }
  private follow(clip?: Passage, offset = 0) {
    this.offset = offset
    if (clip === this.passage) return
    if (this.active) this.fade(this.active)
    this.passage = clip
    this.active = undefined
    if (clip) this.resumePassage()
  }
  // Short transients may also have arrived before the first trusted gesture
  // has finished waking up the audio context.
  private flush(name: Cue) {
    const cue = this.waiting.get(name)
    if (!cue || this.context?.state !== 'running' || !this.data.has(name)) return
    this.waiting.delete(name)
    const delay = (performance.now() - cue.at) * 0.001
    if (delay < 0.67) this.play(name, cue.rate, Math.max(0, delay - 0.14) * cue.rate)
  }
  play = (name: Cue, rate = 1, offset = 0) => {
    if (!this.allowed() || !this.launched) return
    if (name === 'bowl') this.initial = false
    if (name === 'train' || name === 'fracture') return this.follow(name, offset)
    const voice = this.start(name, level[name], rate, offset)
    if (!voice) {
      this.waiting.set(name, { at: performance.now(), rate })
      this.fetch(name)
    }
  }
  private fade(v: Voice) {
    if (!this.context) return
    const t = this.context.currentTime
    v.volume.gain.cancelScheduledValues(t)
    v.volume.gain.setTargetAtTime(0, t, 0.027)
    v.node.stop(t + 0.164)
  }
  private bed(name: Bed, gain: number, rate = 1) {
    this.targets.set(name, [gain, rate])
    const c = this.context
    if (!c || c.state !== 'running') return
    let v = this.loops.get(name)
    if (gain < 0.001) {
      if (v) {
        this.fade(v)
        this.loops.delete(name)
      }
      return
    }
    if (!v) {
      v = this.start(name, 0, rate)
      if (!v) return
      this.loops.set(name, v)
    }
    v.volume.gain.setTargetAtTime(gain, c.currentTime, 0.071)
    v.node.playbackRate.setTargetAtTime(rate, c.currentTime, 0.062)
  }
  mix(j: Journey, above: number) {
    const { step, time, playing, speed } = j
    const street = step === 'through' ? part(time, 13.52, 15.3) : above
    const ground = 1 - street
    this.bed('birds', street * 0.241)
    this.bed('steam', street * 0.079)
    let power = 0,
      rate = 1
    if (step === 'street' || step === 'balance') {
      power = 0.48 * ground
      rate = 0.97 + speed * 0.083
    }
    if (step === 'bite') {
      const omega = j.tried ? Math.abs(j.omega) : cutterRate
      power = part(omega, 0, cutterRate) * 0.69
      rate = 0.644 + Math.min(omega * 1.5, 0.67)
    }
    if (step === 'haul' && playing) {
      power = 0.556 - 0.291 * part(time, 5.88, 9)
      rate = 0.88
    }
    if (step === 'through' && playing) {
      power = (1 - part(time, 2.92, 4.64)) * 0.766
      rate = 1.11 - 0.59 * part(time, 2.54, 4.57)
    }
    if (step === 'push' && (j.held || playing)) {
      power = 0.493
      rate = 0.834
    }
    this.bed('grind', power, rate)
    const lift =
      step === 'line' && ((playing && time < 6) || j.dragging || j.raising || (time >= 6 && time < 7 && j.moving))
    this.bed('pump', step === 'push' && (j.held || playing) ? 0.54 : lift ? 0.308 : 0, step === 'line' ? 0.824 : 1)
    if (step === 'through' && playing && time < 3.664) this.follow('fracture', time)
    else if (step === 'through' && playing && time >= 6.42 && time < 14.02) this.follow('train', time - 6.42)
    else this.follow()
  }
  reset() {
    this.waiting.clear()
    for (const v of this.voices) if (!v.node.loop) this.fade(v)
    this.passage = undefined
    this.active = undefined
    this.initial = false
  }
  private quiet = () => {
    this.waiting.clear()
    for (const { node, volume } of this.voices) {
      node.stop()
      node.disconnect()
      volume.disconnect()
      node.onended = null
    }
    this.voices.clear()
    this.loops.clear()
    this.active = undefined
    if (this.context) void this.context.suspend().catch(() => {})
  }
  dispose() {
    this.off()
    this.stop.abort()
    this.quiet()
    this.bus?.disconnect()
    if (this.context) void this.context.close().catch(() => {})
    this.data.clear()
    this.context = undefined
  }
}
