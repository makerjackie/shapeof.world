/**
 * Sound made on the spot. The energy in a proton is a low, warm chord; as the energy goes the chord goes with it, and at
 * the end there is nothing at all. On the way in there is only air rushing past.
 */
export class Hum {
  private context: AudioContext | null = null
  private master!: GainNode; private chord!: GainNode; private lid!: BiquadFilterNode; private wind!: GainNode; private tone!: BiquadFilterNode
  private closed = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.setOn(true)
  }
  setOn(on: boolean) { if (this.context) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, on ? 0.4 : 0.08) }
  private build(c: AudioContext) {
    this.context = c; this.master = c.createGain(); this.master.gain.value = 0
    const guard = c.createDynamicsCompressor(); guard.threshold.value = -18; guard.ratio.value = 5; this.master.connect(guard).connect(c.destination)
    this.lid = c.createBiquadFilter(); this.lid.type = 'lowpass'; this.lid.frequency.value = 200; this.chord = c.createGain(); this.chord.gain.value = 0; this.lid.connect(this.chord).connect(this.master)
    for (const [f, v] of [[55, 0.5], [82.6, 0.34], [110.3, 0.30], [164.9, 0.16], [220.6, 0.12], [277.5, 0.08], [330.3, 0.05]] as const) {
      const o = c.createOscillator(), g = c.createGain(), wave = c.createOscillator(), depth = c.createGain()
      o.type = f < 100 ? 'triangle' : 'sawtooth'; o.frequency.value = f; g.gain.value = v * 0.5; wave.frequency.value = 0.11 + v * 0.7; depth.gain.value = v * 0.22; wave.connect(depth).connect(g.gain); o.connect(g).connect(this.lid); o.start(); wave.start()
    }
    const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = noise.getChannelData(0); let low = 0
    for (let k = 0; k < d.length; k++) { low += (Math.random() * 2 - 1 - low) * 0.12; d[k] = low * Math.min(1, k / 9000, (d.length - k) / 9000) }
    const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.start(); this.tone = c.createBiquadFilter(); this.tone.type = 'bandpass'; this.tone.frequency.value = 400; this.tone.Q.value = 0.6; this.wind = c.createGain(); this.wind.gain.value = 0; s.connect(this.tone).connect(this.wind).connect(this.master)
  }
  /** `near` is how close we are to a proton, 0 to 1; `speed` is powers of ten a second. */
  update(energy: number, near: number, speed: number) {
    const c = this.context; if (!c || c.state !== 'running') return
    const t = c.currentTime, fast = Math.min(Math.abs(speed) / 2.4, 1)
    this.chord.gain.setTargetAtTime(near * energy ** 0.7 * 0.8, t, 0.08); this.lid.frequency.setTargetAtTime(90 + 900 * energy * near, t, 0.1)
    this.wind.gain.setTargetAtTime(fast * 0.5, t, 0.15); this.tone.frequency.setTargetAtTime(240 + 800 * fast, t, 0.2)
  }
  dispose() { this.closed = true; if (this.context) void this.context.close().catch(() => {}); this.context = null }
}
