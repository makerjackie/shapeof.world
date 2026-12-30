import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { Run } from './model'

type Cue = 'call' | 'open' | 'close' | 'steps'
const duration = { call: .088, open: .31, close: .18, steps: .235 }

type Moment = { time: number; car: number; cue: Cue }
const heard = new WeakMap<Run, Moment[]>()
/** Doors, and people getting in, in the order they are heard. */
export function moments(run: Run): Moment[] {
  let list = heard.get(run)
  if (!list) {
    list = run.legs.flatMap((legs, car) => legs.flatMap(l => l.kind === 'open' || l.kind === 'close' ? [{ time: l.t0, car, cue: l.kind }] : []))
    for (const p of run.people) if (p.board > 0 && Number.isFinite(p.board)) list.push({ time: p.board, car: p.car, cue: 'steps' })
    heard.set(run, list.sort((a, b) => a.time - b.time))
  }
  return list
}

/** Original Foley. Strike a pushbutton, a resonating metal plate, a door
 * latch or two soft soles. The seeded noise is independent of the run. */
function render(cue: Cue, context: AudioContext) {
  const hz = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(hz * duration[cue]), hz)
  const out = buffer.getChannelData(0)
  let state = 83413, air = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / hz
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    const noise = state / 2147483648 - 1
    air += .15 * (noise - air)
    const strike = (age: number, frequency: number, decay: number) => age < 0 ? 0 :
      Math.sin(age * frequency * 2 * Math.PI) * Math.exp(-age * decay) * Math.min(1, age * 700)
    if (cue === 'call') {
      out[i] = .09 * strike(t, 1170, 68) + .12 * strike(t - .024, 480, 90)
    } else if (cue === 'open') {
      out[i] = .043 * strike(t, 908, 15) + .016 * strike(t, 2150, 28)
        + .047 * air * Math.sin(Math.PI * t / duration.open) ** 2
    } else if (cue === 'close') {
      out[i] = .05 * air * Math.sin(Math.PI * t / duration.close) ** 2
        + .048 * strike(t - .093, 174, 60)
    } else {
      out[i] = .09 * strike(t, 145, 48) + .072 * strike(t - .117, 127, 46)
    }
  }
  return buffer
}

function silent() {
  return document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted()
}

export class LiftSounds {
  private context: AudioContext | null = null
  private buffers = new Map<Cue, AudioBuffer>()
  private active = new Map<number, AudioBufferSourceNode>()
  private last: { run: Run, time: number } | null = null

  unlock() {
    if (silent() || typeof AudioContext === 'undefined') return
    try {
      const c = this.context ??= new AudioContext({ latencyHint: 'interactive' })
      if (c.state === 'suspended') void c.resume().catch(() => {})
    } catch {
      // Some embedded browsers lack an output device. The lights still work.
    }
  }

  private hit(cue: Cue, car: number) {
    const c = this.context
    if (silent() || !c || c.state !== 'running') return
    let buffer = this.buffers.get(cue)
    if (!buffer) {
      buffer = render(cue, c)
      this.buffers.set(cue, buffer)
    }
    // One sound per shaft at most. A separate key is reserved for dispatch.
    this.active.get(car)?.stop()
    const voice = c.createBufferSource()
    voice.buffer = buffer
    const pan = c.createStereoPanner?.()
    if (pan) {
      pan.pan.value = car < 0 ? 0 : (car - 1) * .64
      voice.connect(pan).connect(c.destination)
    } else voice.connect(c.destination)
    this.active.set(car, voice)
    voice.onended = () => {
      voice.disconnect()
      pan?.disconnect()
      if (this.active.get(car) === voice) this.active.delete(car)
    }
    voice.start()
  }

  call() { haptic('tick'); this.hit('call', -1) }

  update(run: Run, time: number, playing: boolean) {
    const previous = this.last
    this.last = playing ? { run, time } : null
    if (!playing || !previous || previous.run !== run || time < previous.time || time - previous.time > 9) {
      // A seek or a strategy change must never replay skipped stops.
      this.stop(playing && !previous)
      return
    }
    if (!this.context || silent() || time === previous.time) return
    // One sound per shaft: doors before feet, and a whole crowd getting in is heard as one.
    const cues = new Map<number, Cue>()
    for (const { time: at, car, cue } of moments(run)) {
      if (at <= previous.time) continue
      if (at > time) break
      if (cue !== 'steps' || !cues.has(car)) cues.set(car, cue)
    }
    for (const [car, cue] of cues) this.hit(cue, car)
  }

  stop(keepCall = false) {
    for (const [id, voice] of this.active) {
      if (keepCall && id < 0) continue
      voice.stop()
      this.active.delete(id)
    }
  }

  visibility() {
    this.stop()
    this.last = null
    const c = this.context
    if (!c) return
    if (document.hidden) void c.suspend().catch(() => {})
    else if (!silent()) void c.resume().catch(() => {})
  }

  close() {
    this.stop()
    this.last = null
    void this.context?.close().catch(() => {})
    this.context = null
    this.buffers.clear()
  }
}

export function useLiftSound(run: Run, time: number, playing: boolean) {
  const { muted } = useSiteBgm()
  const [engine] = useState(() => new LiftSounds())
  useEffect(() => {
    const unlock = (event: Event) => { if (event.isTrusted) engine.unlock() }
    const visible = () => engine.visibility()
    const unsubscribe = subscribeWorldPlayback({ onPause: () => engine.stop() })
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('pointerup', unlock, true)
    window.addEventListener('keydown', unlock, true)
    // Bubble after the shell's mute button, so that unmuting is itself enough.
    window.addEventListener('click', unlock)
    document.addEventListener('visibilitychange', visible)
    return () => {
      unsubscribe()
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('pointerup', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      window.removeEventListener('click', unlock)
      document.removeEventListener('visibilitychange', visible)
      engine.close()
    }
  }, [engine])
  useEffect(() => { if (muted) engine.close() }, [engine, muted])
  useEffect(() => { if (!muted) engine.update(run, time, playing) }, [engine, run, time, playing, muted])

  return { call: () => engine.call() }
}
