import { haptic } from '~/lib/app-bridge'
import { FireAudio } from './engine/audio/engine.js'
import { FireAudioEngine, LiveMaster } from './engine/audio/fire-dsp.js'

type Mix = { intensity: number; hrr: number; dhrr: number; camDist: number; camAz: number; wind?: number }
type Cue = { type: 'gust' | 'ignite' | 'log-shift' | 'whoosh'; strength: number }
type Pop = (strength: number) => void

type Voice = {
  start(): Promise<unknown>
  setVolume(v: number): void
  update(c: Mix): void
  trigger(cue: Cue): void
  dispose(): void
}

/** Local, non-secure origins may lack AudioWorklet. Schedule the same
 * synthesizer and peak limiter into short stereo buffers. No sound files. */
class BufferedFire implements Voice {
  private readonly dsp: FireAudioEngine
  private readonly limiter: LiveMaster
  private readonly output: GainNode
  private readonly sources = new Set<AudioBufferSourceNode>()
  private readonly events = new Set<number>()
  private readonly length = 4096
  private readonly left = new Float32Array(this.length)
  private readonly right = new Float32Array(this.length)
  private readonly wetL = new Float32Array(this.length)
  private readonly wetR = new Float32Array(this.length)
  private cursor = 0
  private eventIndex = 0
  private stopped = false

  constructor(private ctx: AudioContext, private pop: Pop) {
    this.dsp = new FireAudioEngine({ sampleRate: ctx.sampleRate, seed: 7 })
    this.limiter = new LiveMaster(ctx.sampleRate)
    this.output = ctx.createGain()
    this.output.gain.value = 0
    this.output.connect(ctx.destination)
  }

  private queue() {
    if (this.stopped) return
    const { ctx, length: size, dsp, left, right } = this
    const out = ctx.createBuffer(2, size, ctx.sampleRate)
    const start = dsp.n
    dsp.render(left, right, this.wetL, this.wetR, size)
    this.limiter.process(left, right, out.getChannelData(0), out.getChannelData(1), size)
    this.cursor = Math.max(this.cursor, ctx.currentTime + .005)
    const source = ctx.createBufferSource()
    source.buffer = out
    source.connect(this.output)
    this.sources.add(source)
    source.onended = () => {
      source.disconnect()
      this.sources.delete(source)
      this.queue()
    }
    source.start(this.cursor)
    const recent: { type: string; n: number; strength: number; source: string }[] = []
    this.eventIndex = dsp.log.read(this.eventIndex, recent)
    for (const e of recent) {
      if (e.source !== 'random' || e.type !== 'pop') continue
      const delay = this.cursor + (e.n - start) / ctx.sampleRate - ctx.currentTime
      const id = window.setTimeout(() => {
        this.events.delete(id)
        if (!this.stopped && ctx.state === 'running') this.pop(e.strength)
      }, Math.max(0, delay * 1000))
      this.events.add(id)
    }
    this.cursor += out.duration
  }

  async start() {
    while (!this.stopped && this.sources.size < 3) this.queue()
  }
  setVolume(v: number) { this.output.gain.setTargetAtTime(v, this.ctx.currentTime, .014) }
  update(controls: Mix) { this.dsp.setControls(controls) }
  trigger(cue: Cue) { this.dsp.schedule(cue) }
  dispose() {
    this.stopped = true
    for (const id of this.events) window.clearTimeout(id)
    this.events.clear()
    for (const src of this.sources) { src.onended = null; src.stop(); src.disconnect() }
    this.sources.clear()
    this.output.disconnect()
  }
}

export class FireSound {
  private voice?: Voice
  private context?: AudioContext
  private pending?: Promise<void>
  private blocked = false
  private disposed = false
  private wanted = false
  private latest: Mix = { intensity: 1, hrr: 1, dhrr: 0, camDist: 2.2, camAz: 0 }

  constructor(private pop: Pop) {}
  get audible() { return this.wanted && !this.blocked && !!this.voice && this.context?.state === 'running' }

  private async connect(ctx: AudioContext) {
    const pop = (strength: number) => {
      if (this.audible && this.latest.intensity > 0) this.pop(strength)
    }
    let voice: Voice | undefined
    if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        const worklet = await FireAudio.create(ctx, { seed: 7, volume: 0 })
        worklet.onEvent((e: { strength: number }) => pop(e.strength))
        voice = worklet
      } catch { /* Some restrictive browsers reject worklet submodules. */ }
    }
    if (this.disposed || ctx !== this.context) { voice?.dispose(); return }
    voice ??= new BufferedFire(ctx, pop)
    this.voice = voice
    voice.update(this.latest)
    await voice.start()
  }

  private sync() {
    const ctx = this.context
    if (!ctx || this.disposed || ctx.state === 'closed') return
    const active = this.wanted && !this.blocked
    this.voice?.setVolume(active ? .65 : 0)
    if (active) {
      // Muting does not freeze the simulation. Resume on the current wind and
      // power without replaying a derivative spike from the previous view.
      if (ctx.state === 'suspended') this.voice?.update({ ...this.latest, dhrr:0 })
      void ctx.resume().catch(() => {})
    }
    else void ctx.suspend().catch(() => {})
  }

  async setSound(on: boolean) {
    if (this.disposed) return false
    if (on && this.audible) return true
    this.wanted = on
    if (!on) { this.sync(); return false }
    if (!this.context) {
      const ctx = new AudioContext({ sampleRate: 48000 })
      this.context = ctx
      // Unlock synchronously inside the input event, before any await.
      void ctx.resume().catch(() => {})
      this.pending = this.connect(ctx).catch(error => {
        if (this.context === ctx) {
          this.voice?.dispose()
          this.voice = this.pending = this.context = undefined
          if (ctx.state !== 'closed') void ctx.close().catch(() => {})
        }
        throw error
      })
    } else this.sync()
    await this.pending
    this.sync()
    return this.wanted && !this.disposed
  }

  suspend(blocked: boolean) {
    this.blocked = blocked
    this.sync()
  }

  update(mix: Mix) {
    this.latest = mix
    if (this.audible) this.voice?.update(mix)
  }

  cue(type: Cue['type'], strength: number) {
    if (type === 'log-shift') haptic('thud', strength)
    if (this.audible) this.voice?.trigger({ type, strength })
  }

  /** Water on hot coals: bright noise that dies away. */
  hiss() {
    const ctx = this.context
    if (!this.audible || !ctx) return
    const long = 3.4, buffer = ctx.createBuffer(1,Math.round(long*ctx.sampleRate),ctx.sampleRate), data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random()*2-1)*(.75+.25*Math.random())
    const source = ctx.createBufferSource(), high = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = buffer
    high.type = 'highpass'; high.frequency.value = 1900
    low.type = 'lowpass'; low.frequency.setValueAtTime(9500,ctx.currentTime)
    low.frequency.exponentialRampToValueAtTime(3200,ctx.currentTime+long)
    gain.gain.setValueAtTime(.0001,ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(.16,ctx.currentTime+.28)
    gain.gain.exponentialRampToValueAtTime(.0004,ctx.currentTime+long)
    source.connect(high).connect(low).connect(gain).connect(ctx.destination)
    source.start()
    source.onended = () => gain.disconnect()
  }

  /** The steel cover touching the ground, or lifting off it. */
  clang(down: boolean) {
    window.setTimeout(() => haptic(down ? 'thud' : 'tap', .8), down ? 720 : 0)
    const ctx = this.context
    if (!this.audible || !ctx) return
    const at = ctx.currentTime+(down ? .72 : 0), level = down ? .055 : .022
    for (const [frequency, strength, seconds] of [[212,1,.9],[547,.6,.62],[934,.35,.42],[1478,.2,.26]] as const) {
      const tone = ctx.createOscillator(), gain = ctx.createGain()
      tone.frequency.value = frequency
      gain.gain.setValueAtTime(.0001,at)
      gain.gain.exponentialRampToValueAtTime(level*strength,at+.006)
      gain.gain.exponentialRampToValueAtTime(.0001,at+seconds)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at+seconds)
      tone.onended = () => gain.disconnect()
    }
  }

  dispose() {
    this.disposed = true
    this.wanted = false
    this.voice?.dispose()
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.context = this.voice = undefined
  }
}
