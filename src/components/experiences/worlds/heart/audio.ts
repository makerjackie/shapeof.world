/**
 * Synthesized S1 ("lub") and S2 ("dub") heart sounds via Web Audio API.
 * Strictly triggered by cardiac valve closure events; zero external audio files.
 * Default muted until the user enables audio from a direct gesture.
 */
export class HeartAudio {
  private ctx: AudioContext | null = null
  private enabled = false
  private masterGain: GainNode | null = null

  public isEnabled(): boolean {
    return this.enabled
  }

  public setEnabled(next: boolean): void {
    this.enabled = next
    if (!next) return
    this.ensureContext()
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (this.ctx) return this.ctx
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    const ctx = new AudioCtx()
    const master = ctx.createGain()
    master.gain.value = 0.52
    master.connect(ctx.destination)
    this.ctx = ctx
    this.masterGain = master
    return ctx
  }

  public playS1(intensity = 1): void {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || ctx.state !== 'running') return
    const t = ctx.currentTime
    const vol = Math.min(1, Math.max(0.2, intensity))
    this.thump(ctx, t, 54, 30, 0.14, 0.85 * vol)
    this.thump(ctx, t + 0.022, 76, 38, 0.09, 0.42 * vol)
  }

  public playS2(intensity = 1): void {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!this.masterGain || !ctx || ctx.state !== 'running') return
    const t = ctx.currentTime
    const vol = Math.min(1, Math.max(0.2, intensity))
    this.thump(ctx, t, 96, 48, 0.095, 0.65 * vol)
    this.thump(ctx, t + 0.015, 132, 68, 0.055, 0.25 * vol)
  }

  private thump(
    ctx: AudioContext,
    startTime: number,
    startHz: number,
    endHz: number,
    duration: number,
    peakGain: number,
  ): void {
    if (!this.masterGain) return
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const env = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(startHz, startTime)
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, endHz), startTime + duration)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(220, startTime)
    filter.Q.setValueAtTime(1.4, startTime)

    env.gain.setValueAtTime(0.0001, startTime)
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.014)
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

    osc.connect(filter)
    filter.connect(env)
    env.connect(this.masterGain)

    osc.start(startTime)
    osc.stop(startTime + duration + 0.02)
  }

  public dispose(): void {
    this.enabled = false
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
      this.masterGain = null
    }
  }
}
