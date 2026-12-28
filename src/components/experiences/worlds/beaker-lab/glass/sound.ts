import type { SoundEvent } from '../frame'
import { clamp, noise } from './draw'

type Resonance = (at: number, hz: number, decay: number, level: number, flow?: number) => void

/**
 * Excite a damped resonator with either a contact impulse or a finite stream
 * of noise. Decay is the time to lose 60 dB. Flow gives the duration of the
 * turbulent excitation, independently of the cavity's short ring-down.
 */
function texture(ac: AudioContext, seed: number, life: number, paint: (add: Resonance) => void) {
  const rate = ac.sampleRate
  const buffer = ac.createBuffer(1, Math.ceil(rate * life), rate)
  const samples = buffer.getChannelData(0)
  const length = samples.length
  paint((at, hz, decay, level, flow = 0) => {
    const first = Math.round(rate * at)
    const count = Math.min(length - first, Math.ceil(rate * (flow + decay)))
    const radius = Math.exp(-6.908 / (rate * decay))
    const angle = 2 * Math.PI * Math.min(.43, hz / rate)
    const a = 2 * radius * Math.cos(angle)
    const b = radius * radius
    const sine = Math.sin(angle)
    const feed = Math.round(rate * flow)
    // Compensate for filter bandwidth so the water has a similar level at
    // different hardware sample rates. Each mode receives its own excitation.
    const drive = sine * Math.sqrt(6 * (1 - b))
    let y = 0
    let prev = feed ? 0 : -sine
    for (let i = 0; i < count; i++) {
      let x = 0
      if (i < feed) {
        const u = i / feed
        const swell = Math.min(u * 4, (1 - u) * 1.333)
        x = (2 * noise(++seed) - 1) * drive * swell * swell * (3 - 2 * swell)
      }
      const next = a * y - b * prev + x
      samples[first + i] += next * level * Math.min(1, i / (rate * .00028))
      prev = y
      y = next
    }
  })
  // Soften coincident impacts, and return to zero even for a truncated tail.
  for (let i = 0; i < length; i++) {
    const s = samples[i]
    samples[i] = s / Math.sqrt(1 + 19 * s * s) * Math.min(1, (length - i - 1) / (rate * .004))
  }
  return buffer
}

/** Synthetic, one-shot acoustic cues. Nothing is created until a user gesture. */
export function createSound() {
  let ctx: AudioContext | undefined
  let master: GainNode | undefined
  let muted = false
  let disposed = false
  let sequence = 0
  const voices = new Set<() => void>()

  let direct = false
  let connecting: ReturnType<typeof setTimeout> | undefined
  let resuming = false
  const pending: { event: SoundEvent; expires: number }[] = []

  function silence() {
    pending.length = 0
    for (const stop of voices) stop()
  }
  if (typeof window !== 'undefined') window.addEventListener('blur', silence)

  function closeContext() {
    const old = ctx
    ctx = undefined
    clearTimeout(connecting)
    connecting = undefined
    resuming = false
    master?.disconnect()
    master = undefined
    old?.removeEventListener?.('statechange', stateChanged)
    if (old && old.state !== 'closed') {
      try { void old.close().catch(() => undefined) } catch { /* Already closed. */ }
    }
  }

  function flush(ac: AudioContext) {
    if (!pending.length || ctx !== ac || muted || disposed || connecting !== undefined || ac.state !== 'running') return
    const now = performance.now()
    for (const { event, expires } of pending.splice(0)) if (now < expires) play(event)
  }

  // The connection and resume promises can both settle while the graph is
  // still suspended. The actual running transition is the final readiness cue.
  function stateChanged(this: AudioContext) {
    flush(this)
  }

  function fallback(ac: AudioContext) {
    if (ctx !== ac) return
    direct = true
    closeContext()
    unlock()
  }

  function unlock() {
    if (muted || disposed || typeof AudioContext === 'undefined') return
    if (ctx?.state === 'closed') {
      silence()
      closeContext()
    }
    if (!ctx) {
      // On supporting browsers open a silent graph inside the gesture, then
      // connect only this graph to the browser default without listing devices.
      type Routed = AudioContext & { setSinkId(id: ''): Promise<void> }
      const route = !direct && globalThis.isSecureContext &&
        typeof (AudioContext.prototype as Routed)?.setSinkId === 'function'
      try {
        const options = route
          ? { latencyHint: 'interactive', sampleRate: 48000, sinkId: { type: 'none' } } as const
          : { latencyHint: 'interactive' } as const
        const ac = new AudioContext(options)
        ctx = ac
        ac.addEventListener?.('statechange', stateChanged)
        master = ac.createGain()
        master.gain.value = .78
        master.connect(ac.destination)
        if (route) {
          connecting = setTimeout(() => fallback(ac), 1500)
          void (ac as Routed).setSinkId('').then(() => {
            if (ctx !== ac) return
            clearTimeout(connecting)
            connecting = undefined
            flush(ac)
          }, () => fallback(ac))
        }
      } catch {
        closeContext()
        if (route) {
          direct = true
          unlock()
        } else pending.length = 0
        return
      }
    }
    const ac = ctx
    if (ac.state === 'running') flush(ac)
    else if (!resuming) {
      resuming = true
      const done = () => {
        if (ctx !== ac) return
        resuming = false
        flush(ac)
      }
      try { void ac.resume().then(done, done) } catch { done() }
    }
  }

  function play(event: SoundEvent) {
    if (!ctx || !master || muted || disposed || ctx.state === 'closed') return
    const { kind, intensity, pan } = event
    const strength = clamp(intensity)
    if (!(strength > 0)) return
    if (connecting !== undefined || ctx.state !== 'running') {
      // Only the most recent two distinct gestures can still sound in sync.
      const index = pending.findIndex(item => item.event.kind === kind)
      if (index >= 0) pending.splice(index, 1)
      if (pending.length === 2) pending.shift()
      pending.push({ event, expires: performance.now() + 400 })
      return
    }
    const ac = ctx
    const destination = master
    const volume = Math.sqrt(strength * Math.min(1, 8 / (voices.size + 1)))
    const variant = ++sequence * 1009
    let index = variant
    const random = () => noise(index++)
    const detune = .973 + random() * .054
    // Anchor all layers together after the event's short buffer has been prepared.
    let started: number | undefined
    const onset = () => (started ??= ac.currentTime + .004)

    function voice(
      source: AudioScheduledSourceNode, wait: number, life: number, peak = 1, attack = 0,
    ) {
      const when = onset() + wait
      const envelope = ac.createGain()
      if (attack > 0) {
        envelope.gain.setValueAtTime(0, when)
        envelope.gain.linearRampToValueAtTime(peak * volume, when + attack)
        envelope.gain.exponentialRampToValueAtTime(.00001, when + life)
      } else {
        envelope.gain.value = volume
      }
      const position = ac.createStereoPanner?.()
      if (position) {
        position.pan.value = clamp(pan, -1, 1) * .64
        envelope.connect(position)
        position.connect(destination)
      } else {
        envelope.connect(destination)
      }
      source.connect(envelope)
      const release = () => {
        source.onended = null
        source.disconnect()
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
      source.start(when)
      source.stop(when + life + .003)
    }

    function ring(start: number, end: number, life: number, peak: number, wait = 0, attack = .0012) {
      const body = ac.createOscillator()
      const now = onset()
      body.frequency.setValueAtTime(start * detune, now + wait)
      body.frequency.exponentialRampToValueAtTime(end * detune, now + wait + life * .72)
      voice(body, wait, life, peak, attack)
    }

    function layer(life: number, paint: (add: Resonance) => void) {
      const source = ac.createBufferSource()
      source.buffer = texture(ac, variant * 557, life, paint)
      voice(source, 0, life)
    }

    if (kind === 'drop') {
      const f = (574 - 211 * strength) * (.95 + .10 * random())
      layer(.148, add => {
        add(0, 1770, .005, .034, .013)
        add(.001, 4100, .003, .018, .010)
        add(.003, 780, .016, .019, .039)
        add(.016, 2440, .014, .023)
        add(.027 + .021 * random(), 1520 + 521 * random(), .023, .017)
        add(.069 + .023 * random(), 742 + 538 * random(), .037, .012)
      })
      // The small air cavity closes after the leading splash.
      ring(f, 2.18 * f, .166, .118, .006, .0022)
      ring(1.48 * f, 1.8 * f, .089, .037, .017)
      ring(206, 114, .135, .081, .001)
    } else if (kind === 'glass') {
      const f = (1370 - 362 * strength) * (.96 + .08 * random())
      const bounce = .019 + .018 * random()
      layer(.22, add => {
        add(0, 3300, .0026, .035, .005)
        add(0, 1340, .008, .021, .013)
        add(.0002, 368, .044, .05)
        add(.0011, f * 1.043, .113, .022)
        add(.0003, f * 3.73, .077, .022)
        add(.0007, f * 5.38, .032, .011)
        add(bounce, 2810, .0031, .016, .006)
        add(bounce, f * 2.19, .071, .013)
        add(bounce, 549, .048, .019)
      })
      ring(f, f * .998, .256, .035, .0004, .0005)
      ring(f * 2.31, f * 2.304, .141, .026, .0002, .0004)
    } else if (kind === 'pour') {
      // A thin stream breaking the surface: a run of small closing cavities over soft turbulence.
      const base = 520 + 260 * strength
      layer(.56, add => {
        add(0, 330, .02, .012, .42)
        add(.02, 1480, .006, .008, .40)
        for (let i = 0; i < 13; i++) {
          const at = .012 + i * .034 + .018 * random()
          const hz = base * (.8 + 1.5 * random() ** 1.6)
          const swell = Math.sin(Math.PI * Math.min(1, (i + 1.4) / 13))
          add(at, hz, .02 + 15 / hz, (.018 + .02 * random()) * (.35 + .65 * swell))
          add(at + .002, hz * 1.9, .007, .007, .008)
        }
      })
      ring(196, 118, .2, .045, .004)
    } else if (kind === 'stir') {
      const tap = .12 + .14 * random()
      const f = 1240 - 208 * strength + 107 * random()
      layer(.88, add => {
        // Low pressure pulses pass the rod while small air pockets open in its wake.
        add(0, 173, .017, .018, .72)
        for (let i = 0; i < 4; i++) {
          const at = .166 * i + .045 * random()
          add(at, 231 + 122 * random(), .018, .024, .32)
          add(at + .026, 480 + 233 * random(), .011, .012, .198)
          for (let j = 0; j < 6; j++) {
            const when = at + .017 + .19 * random()
            const hz = 420 + 1590 * random() ** 2
            add(when, hz, .022 + 17 / hz, .017 + .022 * random())
            add(when, hz * 1.81, .005, .009, .011)
          }
        }
        add(tap, 3040, .0034, .013, .007)
        add(tap + .394, f * 1.034, .089, .013)
        add(tap + .394, f * 2.42, .041, .010)
      })
      ring(f, f * .997, .148, .019, tap, .0006)
      ring(f * 2.32, f * 2.31, .086, .013, tap + .001, .0006)
    } else if (kind === 'bubble') {
      const count = 1 + Math.floor(strength * 3.7)
      const pops = Array.from({ length: count }, (_, i) => ({
        at: .006 + (i + .89 * random()) * (.218 / count),
        hz: 780 + 1790 * random() ** 1.52,
        peak: .016 + .019 * random(),
      }))
      layer(.29, add => {
        for (const { at, hz, peak } of pops) {
          // Brief surface break, then the softer response of the surrounding water.
          add(at, hz * 1.24, .004, peak * .24, .008)
          add(at + .002, hz * .64, .037, peak * .51)
          add(at + .003, 380 + 310 * random(), .018, peak * .17, .036)
          const satellites = Math.floor(2.4 * random())
          for (let i = 0; i < satellites; i++) {
            const t = at + .006 + .035 * random()
            const f = 1270 + 1680 * random()
            add(t, f, .018 + .012 * random(), peak * (.17 + .21 * random()))
          }
        }
      })
      for (const { at, hz, peak } of pops) {
        ring(hz, hz * (.98 + .06 * random()), .02 + 23 / hz, peak, at, .0008)
      }
    } else {
      layer(.54, add => {
        add(0, 916, .004, .026, .27)
        add(.07, 278, .013, .026, .44)
      })
      ring(178, 63, .52, .058, .001, .007)
    }
  }

  function mute(flag: boolean) {
    muted = flag
    if (master) master.gain.value = flag ? 0 : .78
    if (flag) silence()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    mute(true)
    if (typeof window !== 'undefined') window.removeEventListener('blur', silence)
    closeContext()
  }

  return { unlock, play, mute, dispose }
}
