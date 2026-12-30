import { haptic, markWorldContact } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioBlocked, subscribeWorldAudio } from '~/lib/world-playback'

/** Inharmonic glass modes. Holding a zoom never sustains a bass tone. */
export class CoastSound {
  private site = getSiteBgmController()
  private ctx?: AudioContext
  private voices = new Set<OscillatorNode>()
  private diving = false
  private disposed = false
  private quiet = () => {
    for (const source of this.voices) {
      source.disconnect()
      source.stop()
    }
    this.voices.clear()
  }
  private blocked = () => this.disposed || this.site.isMuted() || document.hidden || isWorldAudioBlocked()
  private unsubscribe = this.site.subscribe(() => { if (this.blocked()) this.quiet() })
  private detach = subscribeWorldAudio(blocked => { if (blocked) this.quiet() })

  wake() {
    if (this.blocked() || !window.AudioContext || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch { /* A silent device can still trace the orbit. */ }
  }

  sprinkle() {
    haptic('tap', .54)
    this.wake()
    if (!this.ctx || this.blocked()) return
    for (const [i, f] of [1286, 1713, 1397, 2021].entries()) {
      const at = this.ctx.currentTime + .062*i + .009*i*i
      this.ping(f, .298-i*.029, .118, at)
    }
  }

  private ping(f: number, volume: number, seconds: number, t: number) {
    const ctx = this.ctx
    if (!ctx || this.voices.size >= 7) return
    const osc = ctx.createOscillator(), envelope = ctx.createGain()
    osc.frequency.value = f
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(volume, t + .002)
    envelope.gain.exponentialRampToValueAtTime(.00003, t + seconds)
    osc.connect(envelope).connect(ctx.destination)
    this.voices.add(osc)
    osc.onended = () => { this.voices.delete(osc); osc.disconnect(); envelope.disconnect() }
    osc.start(t)
    osc.stop(t + seconds)
  }

  tap(lap: number) {
    haptic('tick')
    if (!this.ctx) this.wake()
    if (!this.ctx || this.blocked()) return
    const ctx = this.ctx, t = ctx.currentTime
    const f = 876 + 47 * Math.min(9, lap)
    for (const [mode, volume, seconds] of [[1, .265, .39], [2.51, .094, .17], [4.13, .045, .062]]) {
      this.ping(f * mode, volume, seconds, t)
    }
  }

  dive(on: boolean) {
    if (this.diving === on) return
    this.diving = on
    if (!on || !this.ctx || this.blocked()) return
    markWorldContact()
    this.ping(78, .36, .47, this.ctx.currentTime)
  }

  dispose() {
    this.disposed = true
    this.detach()
    this.unsubscribe()
    this.quiet()
    if (this.ctx) void this.ctx.close().catch(() => {})
  }
}
