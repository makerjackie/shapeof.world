import { haptic } from '~/lib/app-bridge'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { onsetAt } from './sounds'

/**
 * One knock: `at` seconds after the valve shuts, a low tone that sinks from `high` to `low` hertz and dies within `long` seconds.
 * Each sound of the heart is two valves shutting a moment apart: mitral and tricuspid, then aortic and pulmonary.
 */
type Knock = { at: number; high: number; low: number; long: number; loud: number }
const FIRST: readonly Knock[] = [{ at: 0, high: 58, low: 34, long: .17, loud: 1 }, { at: .026, high: 74, low: 42, long: .12, loud: .55 }]
const SECOND: readonly Knock[] = [{ at: 0, high: 84, low: 50, long: .1, loud: .62 }, { at: .034, high: 70, low: 44, long: .085, loud: .34 }]

let response: AudioBuffer | undefined
function impulse(c: BaseAudioContext) {
  if (response?.sampleRate === c.sampleRate) return response
  const n = Math.round(c.sampleRate * .32), tail = c.createBuffer(2, n, c.sampleRate)
  for (let k = 0; k < 2; k++) { const d = tail.getChannelData(k); let s = k * 977 + 1, slow = 0; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; slow += (s / 1073741823.5 - 1 - slow) * .035; d[i] = slow * Math.exp(-i / n * 6) * Math.min(1, i / (c.sampleRate * .006)) } }
  return response = tail
}

/** What lies between the heart and the ear: walls of muscle and rib that swallow everything high and let the low part ring on a little. */
export function chest(c: BaseAudioContext, destination: AudioNode = c.destination): AudioNode {
  const into = c.createGain(), push = c.createWaveShaper(), wall = c.createBiquadFilter(), rib = c.createBiquadFilter(), dry = c.createGain(), room = c.createConvolver(), wet = c.createGain(), out = c.createGain()
  // A little overdrive adds the overtones that a phone's small speaker needs to say anything at all about a 40 hertz knock.
  const curve = new Float32Array(1025); for (let i = 0; i < curve.length; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.2 + .25) - Math.tanh(.25) } push.curve = curve; push.oversample = '2x'
  wall.type = 'lowpass'; wall.frequency.value = 210; wall.Q.value = .5; rib.type = 'peaking'; rib.frequency.value = 62; rib.Q.value = .9; rib.gain.value = 4
  room.buffer = impulse(c)
  dry.gain.value = .9
  wet.gain.value = .5
  // The two valve sounds and the resonances add together. Leave room for both
  // channels, even at a high rate. Taper the loudest peaks before the speakers.
  out.gain.value = .17
  const safe = c.createWaveShaper(), shape = new Float32Array(1025)
  for (let i = 0; i < shape.length; i++) {
    const x = i / 512 - 1
    shape[i] = .88 * Math.tanh(1.25 * x)
  }
  safe.curve = shape
  into.connect(push).connect(wall).connect(rib)
  rib.connect(dry).connect(out)
  rib.connect(room).connect(wet).connect(out)
  // The asymmetric drive adds DC. Block it below the valve resonances.
  const dc = c.createBiquadFilter()
  dc.type = 'highpass'
  dc.frequency.value = 18
  dc.Q.value = .7
  out.connect(safe).connect(dc).connect(destination)
  return into
}
let hiss: { rate: number; buffer: AudioBuffer } | null = null
/** Plays the first or the second sound into `into` at time `now`. */
export function knock(c: BaseAudioContext, into: AudioNode, first: boolean, now: number) {
  const sources: AudioScheduledSourceNode[] = []
  if (hiss?.rate !== c.sampleRate) { const b = c.createBuffer(1, Math.round(c.sampleRate * .25), c.sampleRate), d = b.getChannelData(0); let s = 4711; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1 } hiss = { rate: c.sampleRate, buffer: b } }
  for (const k of first ? FIRST : SECOND) {
    const from = now + k.at, to = from + k.long, o = c.createOscillator(), g = c.createGain(), soft = first ? .014 : .007
    o.frequency.setValueAtTime(k.high, from); o.frequency.exponentialRampToValueAtTime(k.low, to); g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(k.loud * .8, from + soft); g.gain.setTargetAtTime(0, from + soft, k.long / 3.4); o.connect(g).connect(into); o.start(from); o.stop(to + k.long)
    // The dull slap of the leaflets and the blood behind them.
    const slap = c.createBufferSource(), low = c.createBiquadFilter(), h = c.createGain(); slap.buffer = hiss!.buffer; low.type = 'lowpass'; low.frequency.value = first ? 95 : 150; low.Q.value = .8; h.gain.setValueAtTime(0, from); h.gain.linearRampToValueAtTime(k.loud * 1.5, from + soft * .8); h.gain.setTargetAtTime(0, from + soft * .8, first ? .026 : .015); slap.connect(low).connect(h).connect(into); slap.start(from); slap.stop(from + .24)
    sources.push(o, slap)
  }
  return sources
}

/** The first gesture unlocks the sound. The simulation, never a second timer,
 * triggers each knock at the same instant that it closes the valves. */
export class Thump {
  private context: AudioContext | null = null
  private voice: { gate: GainNode; sources: AudioScheduledSourceNode[] } | null = null
  private enabled = false
  private waiting: { first: boolean; frame: number } | null = null

  start() {
    if (typeof AudioContext === 'undefined' || document.hidden) return
    if (!this.context || this.context.state === 'closed') {
      try { this.context = new AudioContext() } catch { return }
    }
    this.enabled = true
    if (this.context.state !== 'running') void this.context.resume().catch(() => {})
  }

  /** A heavy frame can delay the React commit long after the model crossing.
   * In the comparison, wait for the illuminated button before scheduling
   * the oscillator. Ignore older renders and drop a missed cue, never replay
   * it after a seek or on the next lap. Other views use the live clock. */
  present(part: number) {
    const cue = this.waiting
    if (!cue || part < cue.frame) return
    this.waiting = null
    if (onsetAt(part) === (cue.first ? 's1' : 's2')) this.play(cue.first)
  }

  play(first: boolean, frame?: number) {
    if (frame === undefined) haptic(first ? 'thud' : 'tap', .8)
    const c = this.context
    if (!this.enabled || !c || c.state !== 'running' || document.hidden || isWorldPaused() || isWorldAudioMuted()) return
    if (frame !== undefined) { this.waiting = { first, frame }; return }
    this.hush()
    // The gate is downstream of the chest. A fresh voice never receives
    // reverb left behind by the previous gesture or the preceding beat.
    const gate = c.createGain()
    gate.connect(c.destination)
    const into = chest(c, gate)
    this.voice = { gate, sources: knock(c, into, first, c.currentTime + .005) }
  }

  hush() {
    this.waiting = null
    const c = this.context, voice = this.voice
    if (!c || !voice) return
    this.voice = null
    const live = this.enabled && c.state === 'running' && !document.hidden && !isWorldPaused() && !isWorldAudioMuted()
    const now = c.currentTime, end = now + (live ? .003 : 0)
    if (live) {
      // Shorter than the 5 ms lead-in. Fade even when the next gesture is
      // immediate, so cutting a vibration at a nonzero sample cannot click.
      voice.gate.gain.setValueAtTime(1, now)
      voice.gate.gain.linearRampToValueAtTime(0, end)
      window.setTimeout(() => voice.gate.disconnect(), 18)
    } else voice.gate.disconnect()
    for (const source of voice.sources) source.stop(end)
  }

  close() {
    this.enabled = false
    this.hush()
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.context = null
  }
}
