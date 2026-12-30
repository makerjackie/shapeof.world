import { haptic, TimedHaptics } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { FireAudio } from './engine/audio/engine.js'
import { FireAudioEngine, LIVE_FIRE, LiveMaster } from './engine/audio/fire-dsp.js'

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
 * spark event clock in short buffers. Only the recordings feed the speakers. */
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
    this.dsp = new FireAudioEngine({ sampleRate: ctx.sampleRate, seed: 7, params: LIVE_FIRE })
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

export function coalLevel({ intensity, wind = 0, camDist }: Mix) {
  const fuel = Math.min(1.75, Math.max(0, (intensity - .08) / .92))
  const near = Math.min(1.25, (2.2 / Math.max(.5, camDist)) ** .34)
  return { level: fuel * near * (1 + .56 * wind), hz: 7500 + fuel * 4900 }
}

export class FireSound {
  private cover = new TimedHaptics()
  private bank = new SoundBank(recordings)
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
        const worklet = await FireAudio.create(ctx, { seed: 7, params: LIVE_FIRE, volume: 0 })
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
    this.voice?.setVolume(0)
    if (active) {
      this.bank.open(ctx)
      this.updateBed()
    } else this.bank.stop()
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
    if (blocked) this.cover.clear()
    this.blocked = blocked
    this.sync()
  }

  private updateBed() {
    const { level, hz } = coalLevel(this.latest)
    this.bank.bed('coals', level, 1, hz)
  }
  update(mix: Mix) {
    this.latest = mix
    if (this.audible) { this.updateBed(); this.voice?.update(mix) }
  }

  cue(type: Cue['type'], strength: number) {
    if (type === 'log-shift') haptic('thud', strength)
    if (type === 'ignite') haptic('tick', strength)
    if (!this.audible) return
    this.voice?.trigger({ type, strength })
    this.bank.play(type === 'log-shift' ? 'log' : 'catch', .66 + .35 * strength)
  }

  hiss() {
    haptic('tap', .5)
    if (this.audible) this.bank.play('steam', 1, 1, 0, 'event')
  }

  clang(down: boolean) {
    this.cover.clear()
    this.cover.after(down ? 720 : 0, down ? 'thud' : 'tap', .8)
    if (this.audible) this.bank.play('lid', down ? .96 : .82, down ? .92 : 1.08, down ? .72 : 0)
  }

  dispose() {
    this.cover.clear()
    this.bank.close()
    this.disposed = true
    this.wanted = false
    this.voice?.dispose()
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.context = this.voice = undefined
  }
}
