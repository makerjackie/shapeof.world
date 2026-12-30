import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'

/** Inharmonic glass modes and a steady, quiet undertone. No samples or loops. */
export class CoastSound {
  private site = getSiteBgmController()
  private ctx?: AudioContext
  private out?: GainNode
  private low?: { oscillator: OscillatorNode; gain: GainNode }
  private diving = false

  private sync = () => {
    if (!this.ctx && this.diving && !this.site.isMuted()) this.wake()
    if (!this.ctx || !this.out) return
    this.out.gain.setTargetAtTime(this.site.isMuted() || document.hidden ? 0 : 1, this.ctx.currentTime, .012)
  }
  private unsubscribe = this.site.subscribe(this.sync)

  wake() {
    if (this.site.isMuted() || document.hidden || !window.AudioContext) return
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext()
      this.out = ctx.createGain()
      this.out.connect(ctx.destination)
      this.sync()
      this.dive(this.diving)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  sprinkle() {
    haptic('tap', .54)
    this.wake()
    if (!this.ctx || this.site.isMuted()) return
    for (const [i, f] of [1286, 1713, 1397, 2021].entries()) {
      const at = this.ctx.currentTime + .062*i + .009*i*i
      this.ping(f, .031-i*.003, .118, at)
    }
  }

  private ping(f: number, volume: number, seconds: number, t: number) {
    const ctx = this.ctx
    if (!ctx || !this.out) return
    const osc = ctx.createOscillator(), envelope = ctx.createGain()
    osc.frequency.value = f
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(volume, t + .002)
    envelope.gain.exponentialRampToValueAtTime(.00003, t + seconds)
    osc.connect(envelope).connect(this.out)
    osc.start(t)
    osc.stop(t + seconds)
  }

  tap(lap: number) {
    haptic('tick')
    if (!this.ctx) this.wake()
    if (!this.ctx || !this.out || this.site.isMuted() || document.hidden) return
    const ctx = this.ctx, t = ctx.currentTime
    const f = 876 + 47 * Math.min(9, lap)
    for (const [mode, volume, seconds] of [[1, .076, .39], [2.51, .027, .17], [4.13, .013, .062]]) {
      this.ping(f * mode, volume, seconds, t)
    }
  }

  dive(on: boolean) {
    this.diving = on
    if (!this.ctx || !this.out) return
    const ctx = this.ctx
    if (on && !this.low) {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain()
      oscillator.frequency.value = 78
      gain.gain.value = 0
      oscillator.connect(gain).connect(this.out)
      gain.gain.setTargetAtTime(.032, ctx.currentTime, .26)
      oscillator.start()
      this.low = { oscillator, gain }
    } else if (!on && this.low) {
      this.low.gain.gain.setTargetAtTime(0, ctx.currentTime, .06)
      this.low.oscillator.stop(ctx.currentTime + .45)
      this.low = undefined
    }
  }

  dispose() {
    this.unsubscribe()
    if (this.ctx) void this.ctx.close().catch(() => {})
  }
}
