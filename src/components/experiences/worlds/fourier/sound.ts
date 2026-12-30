/** Plays the same circles that hang on the machine, sped up to 440 turns a second. Nothing is recorded. */
import { bindWorldMuteGate } from '~/lib/world-playback'
import { NOTE, TONES, type ToneId } from './tones'

/** The opening of the folk song Jasmine Flower: steps above the note in half tones, and beats. */
const TUNE: readonly [number, number][] = [[4, 1], [4, 0.5], [7, 0.5], [9, 0.5], [12, 0.5], [12, 0.5], [9, 0.5], [7, 1], [7, 0.5], [9, 0.5], [7, 2]]
const BEAT = 0.52, LOUD = 0.076
export class Voice {
  on = false
  private context: AudioContext | null = null
  private out: GainNode | null = null
  private pipe: OscillatorNode | null = null
  private silent = true
  private timer = 0
  private at = 0
  private next = 0
  constructor(private tone: ToneId, private kept: number) {}
  toggle() { this.on ? this.stop() : this.start(); return this.on }
  /** Which circles sound: the first `kept` of this tone. */
  set(tone: ToneId, kept: number) { if (tone === this.tone && kept === this.kept) return; this.tone = tone; this.kept = kept; if (this.context && this.pipe) this.pipe.setPeriodicWave(this.shape(this.context)) }
  private shape(c: AudioContext) {
    const a = TONES[this.tone], all = Math.sqrt(a.reduce<number>((s, v) => s + v * v, 0)), n = a.length + 1, re = new Float32Array(n), im = new Float32Array(n)
    for (let i = 1; i < n; i++) im[i] = i <= this.kept ? a[i - 1] / all : 0
    return c.createPeriodicWave(re, im, { disableNormalization: true })
  }
  private start() {
    if (!this.context) {
      const context = this.context = new AudioContext()
      bindWorldMuteGate(context, muted => {
        this.silent = muted
        if (muted && this.out) {
          this.out.gain.cancelScheduledValues(context.currentTime)
          this.out.gain.setValueAtTime(0, context.currentTime)
        }
      })
    }
    // Listen is an explicit local audition. Never unmute subsequent worlds.
    this.silent = false
    const c = this.context
    void c.resume()
    this.on = true
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination)
    const o = (this.pipe = c.createOscillator()); o.setPeriodicWave(this.shape(c)); o.frequency.value = NOTE / 2; o.connect(this.out); o.start()
    this.at = 0; this.next = c.currentTime + 0.06; this.plan(); this.timer = window.setInterval(() => this.plan(), 120)
  }
  /** Writes the notes of the next half second into the future. */
  private plan() {
    const c = this.context, g = this.out?.gain, o = this.pipe; if (!c || !g || !o) return
    if (document.hidden || this.silent) { g.cancelScheduledValues(c.currentTime); g.setValueAtTime(0, c.currentTime); this.next = c.currentTime + 0.2; return }
    while (this.next < c.currentTime + 0.5) {
      const [step, beats] = TUNE[this.at % TUNE.length], long = beats * BEAT, last = this.at % TUNE.length === TUNE.length - 1, t = this.next
      o.frequency.setTargetAtTime((NOTE / 2) * 2 ** (step / 12), t, 0.008); g.setTargetAtTime(LOUD, t, 0.045); g.setTargetAtTime(LOUD * 0.72, t + long * 0.45, 0.2); g.setTargetAtTime(last ? 0 : LOUD * 0.2, t + long - 0.05, 0.03)
      this.next += long + (last ? BEAT * 1.5 : 0); this.at++
    }
  }
  stop() {
    this.on = false
    clearInterval(this.timer)
    const c = this.context, o = this.pipe, g = this.out
    this.pipe = null
    this.out = null
    if (!c || !g || !o) return
    g.gain.cancelScheduledValues(c.currentTime)
    g.gain.setValueAtTime(0, c.currentTime)
    g.disconnect()
    o.stop()
    o.disconnect()
  }
  close() {
    this.stop()
    void this.context?.close().catch(() => {})
    this.context = null
  }
}
