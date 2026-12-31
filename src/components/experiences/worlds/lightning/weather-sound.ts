import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { RATE, type AcousticMap } from './acoustics'
import type { Recording } from './pressure.worker'
import { random } from './model'
import rain from './art/rain.mp3?url&no-inline'
import dog from './art/dog.mp3?url&no-inline'
import sheet from './art/sheet.mp3?url&no-inline'

function blocked() {
  return document.hidden || isWorldAudioMuted() || isWorldPaused() || getSiteBgmController().isMuted()
}

/** Sources share the site mute. No delayed playback of old thunder on unmute.
 * Start decoding local effects only after a genuine interaction. */
export class WeatherSound {
  private ctx?: AudioContext
  private drops?: GainNode
  private corona?: GainNode
  private wind?: GainNode
  private worker?: Worker
  private controller = getSiteBgmController()
  private stopped = false
  private started = false
  private trusted = false
  private leave = false
  private sounding?: AudioBufferSourceNode
  private transient?: GainNode
  private serial = 0
  private latest = { id: 0, at: 0, level: 0 }
  private unsubscribe: () => void
  private detach: () => void
  private abort = new AbortController()
  constructor() {
    this.unsubscribe = this.controller.subscribe(this.sync)
    this.detach = subscribeWorldPlayback({ onPause: this.suspend, onResume: this.sync })
    window.addEventListener('pointerdown', this.gesture, true)
    window.addEventListener('pointerup', this.gesture, true)
    window.addEventListener('keydown', this.gesture, true)
    document.addEventListener('visibilitychange', this.sync)
    window.addEventListener('pagehide', this.suspend)
    window.addEventListener('pageshow', this.sync)
  }
  private gesture = (e: Event) => {
    if (!e.isTrusted || this.stopped) return
    this.trusted = true
    if (!blocked() && this.ctx?.state !== 'running') this.start()
  }
  private sync = () => {
    if (this.stopped) return
    if (blocked()) this.suspend()
    else if (this.trusted) this.start()
  }
  private suspend = () => {
    this.cancel()
    const c = this.ctx
    if (c && c.state !== 'closed') void c.suspend().catch(() => {})
  }
  private start() {
    if (typeof AudioContext === 'undefined' || blocked() || this.stopped) return
    try {
      const c = (this.ctx ??= new AudioContext({ latencyHint: 'interactive' }))
      if (c.state === 'suspended') void c.resume().catch(() => {})
      if (this.started) return
      this.started = true
      const mix = c.createGain(),
        guard = c.createDynamicsCompressor()
      mix.gain.value = 0.71
      guard.threshold.value = -13
      guard.knee.value = 6
      guard.ratio.value = 10
      guard.attack.value = 0.006
      guard.release.value = 0.32
      mix.connect(guard).connect(c.destination)
      const volume = (level: number) => {
        const g = c.createGain()
        g.gain.value = level
        g.connect(mix)
        return g
      }
      this.drops = volume(this.leave ? 0.11 : 0.372)
      this.wind = volume(this.leave ? 0 : 0.16)
      this.corona = volume(0)
      this.worker = new Worker(new URL('./pressure.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({ data }: { data: { id: number; sound: Float32Array<ArrayBuffer> } }) => {
        const { id, at, level } = this.latest
        if (id !== data.id || this.serial !== id || blocked() || this.stopped || c.state !== 'running') return
        const buffer = c.createBuffer(1, data.sound.length, RATE)
        buffer.copyToChannel(data.sound, 0)
        const source = c.createBufferSource(),
          amp = c.createGain()
        this.sounding = source
        this.transient = amp
        source.buffer = buffer
        const time = Math.max(c.currentTime, at)
        amp.gain.setValueAtTime(0, time)
        amp.gain.linearRampToValueAtTime(level, time + 0.034)
        source.connect(amp).connect(mix)
        source.onended = () => {
          source.disconnect()
          amp.disconnect()
          if (this.sounding === source) {
            this.sounding = undefined
            this.transient = undefined
          }
        }
        source.start(time)
      }
      this.ambient(c)
    } catch {
      this.cancel()
    }
  }
  private ambient(c: AudioContext) {
    const generator = random(80635)
    const buzz = c.createBuffer(1, Math.round(c.sampleRate * 2.6), c.sampleRate)
    const pcm = buzz.getChannelData(0)
    for (let i = 0; i < pcm.length; i++) pcm[i] = (generator() - 0.5) * (generator() < 0.024 ? 2.35 : 0.31)
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter()
    source.buffer = buzz
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = 6600
    filter.Q.value = 1.42
    source.connect(filter).connect(this.corona!)
    source.start()
    const play = async (path: string, g: GainNode, delay: number, loop = false) => {
      try {
        const res = await fetch(path, { signal: this.abort.signal })
        if (!res.ok || this.stopped) return
        const data = await c.decodeAudioData(await res.arrayBuffer())
        if (this.stopped) return
        const start = (at: number) => {
          if (this.stopped) return
          const voice = c.createBufferSource()
          voice.buffer = data
          voice.loop = loop
          if (loop) {
            // The pre-roll and post-roll duplicate the ends of a 20 s equal-power splice.
            voice.loopStart = 0.125
            voice.loopEnd = 20.125
            const ramp = c.createGain()
            ramp.gain.setValueAtTime(0, at)
            ramp.gain.linearRampToValueAtTime(1, at + 0.29)
            voice.connect(ramp).connect(g)
          } else {
            voice.connect(g)
            voice.onended = () => {
              voice.disconnect()
              if (path === sheet && !this.stopped) start(c.currentTime + 9 + generator() * 14)
            }
          }
          if (path === sheet) voice.playbackRate.value = 0.78 + generator() * 0.26
          voice.start(at, loop ? 0.125 : 0)
        }
        start(c.currentTime + delay)
      } catch {
        /* The sound layer can be unavailable while the picture still works. */
      }
    }
    void play(rain, this.drops!, 0, true)
    void play(sheet, this.wind!, 0.35)
    const bark = c.createGain()
    bark.gain.value = 0.31
    bark.connect(this.drops!)
    void play(dog, bark, 2.03)
  }
  update(hiss: number, leave: boolean) {
    this.leave = leave
    const c = this.ctx
    if (!c || !this.started || c.state !== 'running' || blocked()) return
    const change = (node: GainNode | undefined, value: number, t: number) => {
      if (!node) return
      const key = this.levels.get(node)
      if (key !== undefined && Math.abs(value - key) < 0.001) return
      this.levels.set(node, value)
      node.gain.setTargetAtTime(value, c.currentTime, t)
    }
    change(this.drops, leave ? 0.044 : 0.372, leave ? 1.23 : 0.17)
    change(this.wind, leave ? 0 : 0.16, 0.23)
    change(this.corona, 0.125 * hiss, 0.067)
  }
  private levels = new Map<GainNode, number>()
  strike(map: AcousticMap, seed: number, volume = 1, delay = map.seconds) {
    this.cancel()
    if (!this.ctx || !this.worker || blocked() || this.stopped) return
    const id = ++this.serial
    this.latest = { id, at: this.ctx.currentTime + delay, level: volume }
    this.worker.postMessage({ id, map, seed } satisfies Recording)
  }
  cancel() {
    ++this.serial
    const c = this.ctx,
      voice = this.sounding,
      g = this.transient
    if (!voice || !c || !g) return
    this.sounding = undefined
    this.transient = undefined
    const now = c.currentTime
    g.gain.cancelScheduledValues(now)
    g.gain.setTargetAtTime(0, now, 0.012)
    try {
      voice.stop(now + 0.072)
    } catch {
      /* Already ended. */
    }
  }
  dispose() {
    this.stopped = true
    this.abort.abort()
    this.cancel()
    this.unsubscribe()
    this.detach()
    this.worker?.terminate()
    window.removeEventListener('pointerdown', this.gesture, true)
    window.removeEventListener('pointerup', this.gesture, true)
    window.removeEventListener('keydown', this.gesture, true)
    window.removeEventListener('pagehide', this.suspend)
    window.removeEventListener('pageshow', this.sync)
    document.removeEventListener('visibilitychange', this.sync)
    if (this.ctx) void this.ctx.close().catch(() => {})
  }
}
