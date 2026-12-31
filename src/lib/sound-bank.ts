import { loadRecording } from './sound-buffer'
import { markWorldSound } from './app-bridge'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldAudio } from './world-playback'

/** Use ?url&no-inline for small local files, /assets/<world>/vN/ for larger
 * ones. A cut is in seconds on the decoded timeline, excluding AAC padding. */
type Signal = (clock: AudioContext) => AudioBuffer
type Take = string | Signal | { url: string; cut: readonly [number, number] }
export type SoundSet = Record<string, Take | readonly Take[]>
type Space = { pan: number; hz: number }
// A field recording can hold two mono perspectives on the same timeline.
// The model mixes them on one clock without starting a second loop.
type Balance = { splitter: ChannelSplitterNode; first: GainNode; second: GainNode }
type Voice = { balance?: Balance; forget(): void; node: AudioBufferSourceNode; amp: GainNode; filter?: BiquadFilterNode; pan?: StereoPannerNode }
type Group = 'bed' | 'action' | 'event'
const live = new Set<Voice>()
const files = (t: Take | readonly Take[]): readonly Take[] => Array.isArray(t) ? t : [t as Take]
const urlOf = (take: Take) => typeof take === 'object' ? take.url : take

function release(v: Voice) {
  v.forget()
  live.delete(v)
  v.node.onended = null
  v.node.disconnect()
  v.amp.disconnect()
  v.filter?.disconnect()
  v.pan?.disconnect()
  v.balance?.splitter.disconnect()
  v.balance?.first.disconnect()
  v.balance?.second.disconnect()
}
/** A voice that is cut short is turned down first, or its wave breaks off with a click. */
const TAIL = .07
function end(v: Voice) {
  v.forget()
  live.delete(v)
  const { context } = v.node, { gain } = v.amp
  if (!context || context.state !== 'running') {
    v.node.stop()
    release(v)
    return
  }
  const now = context.currentTime, from = gain.value
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(from, now)
  gain.linearRampToValueAtTime(0, now + TAIL)
  v.node.stop(now + TAIL + .005)
}

/** Where a take is cut out of a longer recording, the wave may be anywhere at that moment. It gets to rest there. */
const ROUND = .012
function roundOff(buffer: AudioBuffer, to: number) {
  const end = Math.min(buffer.length, Math.round(to * buffer.sampleRate)), long = Math.min(end, Math.round(ROUND * buffer.sampleRate))
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const wave = buffer.getChannelData(channel)
    for (let i = 0; i < long; i++) wave[end - long + i] *= 1 - (i + 1) / long
  }
}

/** Owned by the scene. No factory, fetch, or decode runs on import or mount. */
export class SoundBank<K extends string> {
  private context?: AudioContext
  private owned = false
  private output?: AudioNode
  private off?: () => void
  private abort?: AbortController
  private buffers = new Map<string | Signal, AudioBuffer>()
  private last = new Map<K, number>()
  private rounded = new Set<Take>()
  private shots = new Set<Voice>()
  private loop?: Voice
  private requested?: { name: K; level: number; second?: number; rate: number; hz: number; pan: number }
  private blocked = false

  constructor(private sounds: Record<K, SoundSet[string]>, private mix: Partial<Record<Group | 'pitchJitter', number>> = {}, private maxShots = 7) {}

  /** For scenes that have no existing gesture handler or audio clock. */
  listen() {
    const unlock = (event: Event) => { if (event.isTrusted) this.open() }
    const events = ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'] as const
    for (const event of events) window.addEventListener(event, unlock, { capture: true, passive: true })
    return () => {
      for (const event of events) window.removeEventListener(event, unlock, true)
      this.close()
    }
  }

  /** Call from the world's unlock gesture. Share an existing clock when available. */
  open(clock?: AudioContext, output?: AudioNode) {
    if (typeof window === 'undefined' || document.hidden || isWorldAudioMuted() || isWorldPaused()) return
    if (!this.context) {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
      try { this.context = clock ?? new AudioContext({ latencyHint: 'interactive' }) } catch { return }
      this.owned = !clock
      this.output = output
      this.abort = new AbortController()
      this.off = subscribeWorldAudio(blocked => {
        this.blocked = blocked
        if (blocked) this.silence()
        else this.updateLoop()
      })
      const urls = new Set((Object.keys(this.sounds) as K[]).flatMap(key => files(this.sounds[key]).map(urlOf)))
      for (const url of urls) {
        // Exact pitches (for instance the ECG marker) use the same gate and voice limit.
        if (typeof url === 'function') this.buffers.set(url, url(this.context))
        else void this.load(url, this.context, this.abort.signal)
      }
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
  }

  private async load(url: string, ctx: AudioContext, parent: AbortSignal) {
    const buffer = await loadRecording(ctx, url, parent)
    if (!buffer || parent.aborted) return
    this.buffers.set(url, buffer)
    this.updateLoop()
  }

  private start(name: K, group: Group, level: number, rate: number, delay = 0, space?: Space) {
    const c = this.context, bed = group === 'bed'
    if (!c || this.blocked || document.hidden || c.state === 'closed' || (!bed && c.state !== 'running')) return
    const variants = files(this.sounds[name])
    // Choose uniformly from all but the previous take.
    const last = this.last.get(name)
    const choices = last === undefined ? variants.length : variants.length - 1
    const index = ((last ?? -1) + 1 + Math.floor(Math.random() * choices)) % variants.length
    const take = variants[index], buffer = this.buffers.get(urlOf(take))
    if (!buffer || level <= 0 || rate <= 0) return
    const [from, to] = typeof take === 'object' ? take.cut : [0, buffer.duration]
    const length = Math.min(to, buffer.duration) - from
    if (length <= 0) return
    if (!bed && this.shots.size >= this.maxShots) {
      const oldest = this.shots.values().next().value
      if (oldest) end(oldest)
    }
    if (live.size >= 8) {
      const oldest = Array.from(live).find(v => !v.node.loop)
      if (!oldest) return
      end(oldest)
    }
    this.last.set(name, index)
    const node = c.createBufferSource(), amp = c.createGain()
    const v: Voice = { node, amp, forget: () => this.shots.delete(v) }
    const varied = variants.length > 1
    node.buffer = buffer
    const jitter = varied ? this.mix.pitchJitter ?? .02 : 0
    node.playbackRate.value = rate * (1 + jitter * (2 * Math.random() - 1))
    amp.gain.value = bed ? 0 : level * (this.mix[group] ?? 1) * (varied ? .96 + .08 * Math.random() : 1)
    if (bed) {
      node.loop = true
      node.loopStart = from
      node.loopEnd = from + length
    } else this.shots.add(v)
    if (bed || space) {
      v.filter = c.createBiquadFilter()
      v.filter.type = 'lowpass'
      v.filter.Q.value = -3
      v.pan = c.createStereoPanner()
      v.filter.frequency.value = space?.hz ?? 19000
      v.pan.pan.value = space?.pan ?? 0
      if (bed && this.requested?.second !== undefined) {
        const splitter = c.createChannelSplitter(2), first = c.createGain(), second = c.createGain()
        v.balance = { splitter, first, second }
        first.gain.value = second.gain.value = 0
        node.connect(splitter)
        splitter.connect(first, 0).connect(v.filter)
        splitter.connect(second, 1).connect(v.filter)
      } else node.connect(v.filter)
      v.filter.connect(v.pan).connect(amp)
    } else node.connect(amp)
    amp.connect(this.output ?? c.destination)
    live.add(v)
    node.onended = () => release(v)
    if (bed) node.start(c.currentTime, from)
    else {
      if (typeof take === 'object' && !this.rounded.has(take)) { this.rounded.add(take); roundOff(buffer, from + length) }
      node.start(c.currentTime + Math.max(0, delay), from, length)
    }
    return v
  }

  play(name: K, level = 1, rate = 1, delay = 0, group: 'action' | 'event' = 'action', space?: Space) {
    const played = !!this.start(name, group, level, rate, delay, space)
    if (played && delay <= .05) markWorldSound()
    return played
  }

  /** A scalar preserves stereo. A pair mixes the two mono channels explicitly. */
  bed(name: K, amount: number | readonly [number, number], rate = 1, hz = 19000, pan = 0) {
    const level = typeof amount === 'number' ? amount : amount[0]
    const second = typeof amount === 'number' ? undefined : amount[1]
    const prev = this.requested
    if (prev?.name === name && prev.level === level && prev.second === second && prev.rate === rate && prev.hz === hz && prev.pan === pan) return
    if (this.loop && (name !== prev?.name || !!this.loop.balance !== (second !== undefined))) {
      end(this.loop)
      this.loop = undefined
    }
    this.requested = { name, level, second, rate, hz, pan }
    this.updateLoop()
  }

  private updateLoop() {
    const m = this.requested, c = this.context
    if (!m || !c || this.blocked || document.hidden) return
    if (!this.loop && (m.level > 0 || m.second)) this.loop = this.start(m.name, 'bed', 1, m.rate)
    if (!this.loop) return
    const t = c.currentTime
    const balance = this.loop.balance
    if (balance) {
      balance.first.gain.setTargetAtTime(m.level, t, .056)
      balance.second.gain.setTargetAtTime(m.second ?? 0, t, .056)
    }
    this.loop.amp.gain.setTargetAtTime((balance ? 1 : m.level) * (this.mix.bed ?? 1), t, .056)
    this.loop.node.playbackRate.setTargetAtTime(m.rate, t, .06)
    this.loop.filter!.frequency.setTargetAtTime(m.hz, t, .051)
    this.loop.pan!.pan.setTargetAtTime(m.pan, t, .06)
  }

  cancelShots() {
    for (const v of this.shots) end(v)
    this.shots.clear()
  }
  private silence() {
    this.cancelShots()
    if (this.loop) { end(this.loop); this.loop = undefined }
  }
  stop() { this.requested = undefined; this.silence() }
  close() {
    this.stop()
    this.abort?.abort()
    this.off?.()
    if (this.owned) void this.context?.close().catch(() => {})
    this.context = undefined
    this.output = undefined
    this.blocked = false
    this.buffers.clear()
    this.last.clear()
  }
}
