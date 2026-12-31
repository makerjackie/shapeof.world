// WebAudio side: pre-renders every string/fret sample the song needs, then schedules them with a
// look-ahead timer. Song time == AudioContext time, so the visuals can never drift from the sound.
//
// Lifecycle rules (SHELL_STANDARD §8):
//  - the context is created only from a user gesture (`ensureContext` is called by a click handler);
//  - hiding the page suspends sound temporarily and never overrides the visitor's own pause;
//  - after `dispose()` no late callback may play, schedule or attach anything.
import { haptic } from '~/lib/app-bridge'
import { bindWorldMuteGate } from '~/lib/world-playback'
import type { Arrangement, NoteEvent } from './ukulele-arranger'
import { OPEN_STRING_MIDI, pluckFraction } from './ukulele-geometry'
import { bodyImpulse, renderPluck } from './ukulele-synth'

const LOOKAHEAD = 1.0 // seconds of notes scheduled ahead
const PAN = [-0.22, -0.08, 0.08, 0.22]

export type PlayerState = 'idle' | 'playing' | 'paused' | 'ended'

type Voice = { src: AudioBufferSourceNode; gain: GainNode }

/** A small, warm room: early reflections and a short dark tail (no long "empty hall" wash). */
function makeRoom(ctx: BaseAudioContext, seconds: number, rt60: number): AudioBuffer {
  const sr = ctx.sampleRate
  const len = Math.floor(sr * seconds)
  const buf = ctx.createBuffer(2, len, sr)
  const k = 6.9078 / rt60 // amplitude decay for -60 dB at rt60
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let lp = 0
    let lp2 = 0
    const pre = Math.floor(sr * (0.011 + ch * 0.0017))
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr
      const x = Math.random() * 2 - 1
      const a = 0.55 * Math.exp(-t * 7) // highs die first
      lp += (0.06 + a) * (x - lp)
      lp2 += 0.5 * (lp - lp2)
      d[i] = lp2 * Math.exp(-t * k) * Math.min(1, t / 0.012)
    }
    ;[0.0123, 0.0191, 0.0276, 0.0359].forEach((tt, j) => {
      // a few discrete early reflections
      const at = Math.floor(sr * (tt + ch * 0.0009))
      if (at < len) d[at] += (0.55 - j * 0.1) * (j % 2 ? -1 : 1)
    })
  }
  return buf
}

/** Everything between a plucked string and the speaker: the body, a little tone shaping, a compressor and a room. */
export function buildChain(ctx: BaseAudioContext, volume: number): { input: GainNode; master: GainNode } {
  const input = ctx.createGain()

  // the whole mix goes through one body: air + top-plate modes (see bodyImpulse)
  const bodyConv = ctx.createConvolver()
  bodyConv.normalize = false
  const ir = bodyImpulse(ctx.sampleRate)
  const irBuf = ctx.createBuffer(1, ir.length, ctx.sampleRate)
  irBuf.getChannelData(0).set(ir)
  bodyConv.buffer = irBuf

  // a ukulele has little real bass: roll off under ~190 Hz, tame the very top a little
  const biquad = (type: BiquadFilterType, f: number, q: number, g: number) => {
    const b = ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    b.gain.value = g
    return b
  }
  const hp = biquad('highpass', 185, 0.75, 0)
  const warm = biquad('peaking', 330, 0.9, 1.5)
  const air = biquad('highshelf', 6500, 0.7, -2.5)
  input.connect(bodyConv)
  bodyConv.connect(hp)
  hp.connect(warm)
  warm.connect(air)

  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -15
  comp.knee.value = 14
  comp.ratio.value = 2.6
  comp.attack.value = 0.006
  comp.release.value = 0.2
  const master = ctx.createGain()
  master.gain.value = volume
  const room = ctx.createConvolver()
  room.buffer = makeRoom(ctx, 1.1, 0.8)
  const wet = ctx.createGain()
  wet.gain.value = 0.11
  air.connect(comp)
  comp.connect(master)
  master.connect(ctx.destination)
  air.connect(room)
  room.connect(wet)
  wet.connect(master)
  return { input, master }
}

/** One note of string `s` at fret `f`, as samples. */
export const pluckSamples = (rate: number, s: number, f: number) =>
  renderPluck(rate, OPEN_STRING_MIDI[s] + f, { seed: 3 + s * 5 + (f % 5), beta: pluckFraction(f) })

/** Connect one note to the chain. Softer plucks are darker. */
export function connectNote(ctx: BaseAudioContext, input: AudioNode, buf: AudioBuffer, s: number, vel: number) {
  const src = ctx.createBufferSource()
  src.buffer = buf
  const gain = ctx.createGain()
  gain.gain.value = vel ** 1.25 * 0.95
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 0.5
  tone.frequency.value = 1800 + 9500 * vel * vel
  const pan = ctx.createStereoPanner()
  pan.pan.value = PAN[s]
  src.connect(gain)
  gain.connect(tone)
  tone.connect(pan)
  pan.connect(input)
  return { src, gain, tone, pan }
}

export class UkulelePlayer {
  state: PlayerState = 'idle'
  onEnd: (() => void) | null = null

  private ctx: AudioContext | null = null
  private input: GainNode | null = null
  private master: GainNode | null = null
  private arr: Arrangement | null = null
  private buffers = new Map<string, AudioBuffer>()
  private raw = new Map<string, { rate: number; data: Float32Array }>()
  private waiting: { s: number; f: number; vel: number; asked: number } | null = null
  private voices: Array<Voice> = []
  private last: Array<Voice | null> = [null, null, null, null]
  private nextIdx = 0
  private t0 = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private volume = .9
  private pausedAt = 0
  private systemSuspended = false
  private disposed = false
  /** Bumped by load/stop/dispose so an `await` that straddles one of them can tell it is stale. */
  private epoch = 0

  /** Must be called from a user gesture the first time. */
  ensureContext(): AudioContext {
    if (this.disposed) throw new Error('player disposed')
    if (this.ctx) return this.ctx
    const AudioContextClass = window.AudioContext
      ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = (this.ctx = new AudioContextClass({ latencyHint: 'interactive' }))
    const { input, master } = buildChain(ctx, this.volume)
    this.input = input
    this.master = master
    bindWorldMuteGate(ctx, muted => this.setMuted(muted))
    return ctx
  }

  /**
   * Call from every touch, click and key. A finger going down does not count as permission to make sound, only
   * its lifting does, so a pluck asked for on the way down waits here and sounds the moment it is allowed.
   */
  unlock() {
    if (this.disposed || this.state === 'paused' || this.systemSuspended) return
    try {
      const ctx = this.ensureContext()
      if (ctx.state !== 'running') void ctx.resume().catch(() => undefined)
    } catch {
      /* no sound in this browser: the picture still works */
    }
  }

  /** Sound has been allowed and is on. */
  get awake() {
    return this.ctx?.state === 'running'
  }

  /** Pluck string `s` at fret `f` now, outside any song. */
  strike(s: number, f: number, vel: number) {
    if (this.disposed) return
    haptic('tick', vel)
    if (!this.volume) return
    let ctx: AudioContext
    try {
      ctx = this.ensureContext()
    } catch {
      return
    }
    if (ctx.state === 'running') {
      this.voice(s, f, vel, ctx.currentTime + 0.004)
      return
    }
    this.waiting = { s, f, vel, asked: performance.now() }
    void ctx.resume().then(() => {
      const note = this.waiting
      this.waiting = null
      if (note && !this.disposed && this.volume && ctx.state === 'running' && performance.now() - note.asked < 1500) this.voice(note.s, note.f, note.vel, ctx.currentTime + 0.004)
    }).catch(() => undefined)
  }

  /** Work out a note before anyone asks for it, so the first pluck does not wait for the arithmetic. */
  prepare(s: number, f: number) {
    const key = `${s}:${f}`
    if (!this.disposed && !this.buffers.has(key) && !this.raw.has(key)) this.raw.set(key, { rate: this.ctx?.sampleRate ?? 48000, data: pluckSamples(this.ctx?.sampleRate ?? 48000, s, f) })
  }

  /** The note as a buffer. There are at most 4 x 16 of them, so they are kept. */
  private bufferFor(s: number, f: number): AudioBuffer {
    const key = `${s}:${f}`
    const ready = this.buffers.get(key)
    if (ready) return ready
    const ctx = this.ctx!
    const early = this.raw.get(key)
    const data = early?.rate === ctx.sampleRate ? early.data : pluckSamples(ctx.sampleRate, s, f)
    this.raw.delete(key)
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate)
    buf.getChannelData(0).set(data)
    this.buffers.set(key, buf)
    return buf
  }

  /** Get a song ready: every note it needs is rendered before it starts. */
  load(arr: Arrangement) {
    this.stop()
    this.ensureContext()
    this.arr = arr
    arr.events.forEach((e) => this.bufferFor(e.s, e.f))
  }

  /**
   * Song time in seconds, as the visitor is hearing it: the audio clock minus the device's output latency, so the
   * picture does not run ahead of the sound on Bluetooth and other slow outputs.
   */
  get time(): number {
    if (!this.ctx) return 0
    if (this.state === 'paused' || this.state === 'idle') return this.pausedAt
    const latency = (this.ctx as AudioContext & { outputLatency?: number }).outputLatency
    const heard = typeof latency === 'number' && Number.isFinite(latency) ? Math.min(Math.max(latency, 0), 0.35) : 0
    return this.ctx.currentTime - heard - this.t0
  }

  async start(from = 0) {
    const ctx = this.ensureContext()
    const epoch = this.epoch
    if (ctx.state === 'suspended') await ctx.resume()
    if (this.disposed || !this.arr || epoch !== this.epoch) return
    this.stopVoices()
    this.systemSuspended = false
    this.t0 = ctx.currentTime + 0.35 - from // short lead-in so the first note is never clipped
    this.nextIdx = this.indexAt(from)
    this.state = 'playing'
    this.startTimer()
    this.tick()
  }

  private startTimer() {
    if (this.timer) clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 25)
  }

  private indexAt(t: number): number {
    const ev = this.arr!.events
    let lo = 0
    let hi = ev.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (ev[m].t < t - 0.02) lo = m + 1
      else hi = m
    }
    return lo
  }

  private tick() {
    if (this.disposed || this.state !== 'playing' || !this.ctx || !this.arr) return
    const ev = this.arr.events
    const songT = this.ctx.currentTime - this.t0
    while (this.nextIdx < ev.length && ev[this.nextIdx].t <= songT + LOOKAHEAD) {
      this.schedule(ev[this.nextIdx++])
    }
    if (songT > this.arr.duration) {
      this.state = 'ended'
      if (this.timer) clearInterval(this.timer)
      this.timer = null
      this.pausedAt = this.arr.duration
      this.onEnd?.()
    }
  }

  private schedule(e: NoteEvent) {
    if (!this.ctx) return
    const when = this.t0 + e.t
    if (when >= this.ctx.currentTime - 0.03) this.voice(e.s, e.f, e.vel, when)
  }

  private voice(s: number, f: number, vel: number, when: number) {
    const ctx = this.ctx
    if (this.disposed || !ctx || !this.input) return
    const prev = this.last[s]
    if (prev) {
      // a new pluck on the same string damps the old one
      const at = Math.max(ctx.currentTime, when - 0.004)
      prev.gain.gain.setTargetAtTime(0, at, 0.02)
      try {
        prev.src.stop(Math.max(ctx.currentTime, when) + 0.12)
      } catch {
        /* already stopped */
      }
    }
    const { src, gain, tone, pan } = connectNote(ctx, this.input, this.bufferFor(s, f), s, vel)
    src.start(Math.max(when, ctx.currentTime))
    const voice: Voice = { src, gain }
    this.last[s] = voice
    this.voices.push(voice)
    src.onended = () => {
      const i = this.voices.indexOf(voice)
      if (i >= 0) this.voices.splice(i, 1)
      if (this.last[s] === voice) this.last[s] = null
      try {
        src.disconnect()
        gain.disconnect()
        tone.disconnect()
        pan.disconnect()
      } catch {
        /* noop */
      }
    }
  }

  /** Damp everything over a few hundredths of a second: stopping a buffer dead is heard as a click. */
  private stopVoices() {
    const now = this.ctx?.currentTime ?? 0
    this.voices.forEach((v) => {
      try {
        v.gain.gain.setTargetAtTime(0, now, 0.012)
        v.src.stop(now + 0.08)
      } catch {
        /* noop */
      }
    })
    this.voices = []
    this.last = [null, null, null, null]
  }

  async pause() {
    if (this.state !== 'playing' || !this.ctx) return
    this.pausedAt = this.time
    this.state = 'paused'
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    await this.ctx.suspend()
  }

  async resume() {
    if (this.state !== 'paused' || !this.ctx) return
    const epoch = this.epoch
    await this.ctx.resume() // context time was frozen, so t0 is still valid
    if (this.disposed || epoch !== this.epoch || this.state !== 'paused') return
    this.state = 'playing'
    this.startTimer()
    this.tick()
  }

  async seek(t: number) {
    if (!this.arr) return
    const to = Math.max(0, Math.min(this.arr.duration - 0.05, t))
    if (this.state === 'paused' && this.ctx) {
      this.stopVoices()
      this.pausedAt = to
      this.t0 = this.ctx.currentTime - to
      this.nextIdx = this.indexAt(to)
      return
    }
    this.stopVoices()
    this.pausedAt = to
    await this.start(to)
  }

  stop() {
    this.epoch++
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.stopVoices()
    const asleep = this.state === 'paused'
    this.state = 'idle'
    this.pausedAt = 0
    if (asleep) this.unlock()
  }

  setMuted(muted: boolean) {
    this.volume = muted ? 0 : .9
    if (muted) this.waiting = null
    if (!this.master || !this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    if (muted) this.master.gain.setValueAtTime(0, t)
    else this.master.gain.setTargetAtTime(this.volume, t, .012)
  }

  /** The page was hidden: hold the sound without touching the visitor's play/pause choice. */
  suspendForSystem() {
    if (this.disposed || !this.ctx || this.state !== 'playing' || this.systemSuspended) return
    this.systemSuspended = true
    void this.ctx.suspend()
  }

  /** The page is visible again: resume only what the system (not the visitor) paused. */
  resumeFromSystem() {
    if (this.disposed || !this.ctx || !this.systemSuspended) return
    this.systemSuspended = false
    if (this.state === 'playing') void this.ctx.resume()
  }

  dispose() {
    this.disposed = true
    this.epoch++
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.onEnd = null
    this.stopVoices()
    this.buffers.clear()
    this.raw.clear()
    this.waiting = null
    const ctx = this.ctx
    this.ctx = null
    this.input = null
    this.master = null
    this.state = 'idle'
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined)
  }
}
