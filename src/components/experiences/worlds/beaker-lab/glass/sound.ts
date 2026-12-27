import type { SoundEvent } from '../frame'
import { clamp, noise } from './draw'

/** Synthetic, one-shot acoustic cues. Nothing is created until a user gesture. */
export function createSound() {
  let ctx: AudioContext | undefined
  let master: GainNode | undefined
  let hiss: AudioBuffer | undefined
  let muted = false
  let disposed = false
  let sequence = 0
  const voices = new Set<() => void>()

  function unlock() {
    if (muted || disposed || typeof AudioContext === 'undefined') return
    try {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' })
        master = ctx.createGain()
        master.gain.value = .78
        master.connect(ctx.destination)
      }
      if (ctx.state === 'suspended' || String(ctx.state) === 'interrupted') {
        void ctx.resume().catch(() => undefined)
      }
    } catch {
      // A browser can deny an audio session. The physical feedback remains visible.
    }
  }

  function play({ kind, intensity, pan }: SoundEvent) {
    if (!ctx || !master || muted || disposed || ctx.state === 'closed') return
    const ac = ctx
    const destination = master
    const strength = clamp(intensity)
    if (!(strength > 0)) return
    const now = ac.currentTime
    const volume = Math.sqrt(strength)
    const variant = ++sequence * 1009
    const detune = .973 + noise(variant) * .054

    function voice(
      source: AudioScheduledSourceNode, wait: number, life: number, peak: number,
      attack: number, filter?: BiquadFilterNode,
    ) {
      const onset = now + wait
      const envelope = ac.createGain()
      envelope.gain.setValueAtTime(0, onset)
      envelope.gain.linearRampToValueAtTime(peak * volume, onset + attack)
      envelope.gain.exponentialRampToValueAtTime(.00001, onset + life)
      const position = ac.createStereoPanner?.()
      if (position) {
        position.pan.value = clamp(pan, -1, 1) * .64
        envelope.connect(position)
        position.connect(destination)
      } else {
        envelope.connect(destination)
      }
      if (filter) source.connect(filter).connect(envelope)
      else source.connect(envelope)
      const release = () => {
        source.onended = null
        source.disconnect()
        filter?.disconnect()
        envelope.disconnect()
        position?.disconnect()
        voices.delete(stop)
      }
      const stop = () => {
        source.stop()
        release()
      }
      if (voices.size >= 32) voices.values().next().value?.()
      voices.add(stop)
      source.onended = release
      source.start(onset)
      source.stop(onset + life + .003)
    }

    function ring(start: number, end: number, life: number, peak: number, wait = 0) {
      const body = ac.createOscillator()
      body.frequency.setValueAtTime(start * detune, now + wait)
      body.frequency.exponentialRampToValueAtTime(end * detune, now + wait + life * .72)
      voice(body, wait, life, peak, .0026)
    }
    function wash(from: number, to: number, life: number, peak: number, wait = 0) {
      if (!hiss) {
        hiss = ac.createBuffer(1, Math.ceil(ac.sampleRate * .76), ac.sampleRate)
        const samples = hiss.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * noise(9973 + i) - 1
      }
      const water = ac.createBufferSource()
      water.buffer = hiss
      const band = ac.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = .89
      band.frequency.setValueAtTime(from, now + wait)
      band.frequency.exponentialRampToValueAtTime(to, now + wait + life)
      voice(water, wait, life, peak, Math.min(.045, life * .10), band)
    }
    if (kind === 'drop') {
      const f = 570 - 205 * strength
      ring(f, 2.51 * f, .19, .138)
      ring(1.49 * f, 1.9 * f, .10, .051, .013)
      ring(182, 112, .138, .09)
      wash(4500, 1380, .105, .088)
    } else if (kind === 'glass') {
      const f = 1387 - 314 * strength
      ring(f, f * .993, .66, .057)
      ring(f * 2.39, f * 2.38, .38, .026)
      ring(f * 4.12, f * 4.11, .17, .012)
      wash(5200, 3200, .05, .054)
    } else if (kind === 'stir') {
      wash(620, 2240, .73, .153)
      wash(1880, 390, .56, .132, .18)
      wash(650, 1550, .45, .098, .44)
      ring(1060, 1056, .27, .035, .094)
      ring(2449, 2443, .18, .017, .094)
      ring(988, 992, .27, .022, .483)
    } else if (kind === 'bubble') {
      const count = 1 + Math.floor(strength * 5)
      for (let i = 0; i < count; i++) {
        const f = 602 + 1388 * noise(variant + i + 1)
        const wait = i * .048 + noise(variant + 9 * i) * .035
        ring(f, f * 1.71, .06 + 33 / f, .032, wait)
      }
      wash(2300, 4300, .27, .023)
    } else {
      wash(1950, 168, .69, .144)
      ring(178, 63, .52, .066)
    }
  }

  function mute(flag: boolean) {
    muted = flag
    if (master) master.gain.value = flag ? 0 : .78
    if (flag) for (const stop of voices) stop()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    mute(true)
    master?.disconnect()
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined)
    ctx = undefined
    master = undefined
    hiss = undefined
  }

  return { unlock, play, mute, dispose }
}
