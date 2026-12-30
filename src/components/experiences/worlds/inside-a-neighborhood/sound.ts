import { noiseBuffer } from '~/lib/ambient-audio'
import { useEffect, useState } from 'react'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { StepId } from './story'

export type SoundFrame = {
  step: StepId; hour: number; rain: number; paused: boolean
  pump: number; ride: number; inside: boolean; power: number
  /** Changes with every footstep on the way home, -1 while standing. */
  foot: number; car: number
}
type Cue = 'switch' | 'door' | 'lid' | 'chime' | 'soil' | 'reset'
const part = (x: number) => Math.min(1, Math.max(0, x))

function ambience(c: AudioContext) {
  const out = c.createGain(), soft = c.createDynamicsCompressor()
  soft.threshold.value = -16; soft.ratio.value = 4
  out.gain.value = 0
  out.gain.setTargetAtTime(.8, c.currentTime, .2)
  out.connect(soft).connect(c.destination)
  let seed = 7741
  const dice = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const hiss = noiseBuffer(c, 7741, 1)
  const bed = (hz: number, q: number) => {
    const source = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = hiss; source.loop = true
    band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = q
    gain.gain.value = 0
    source.connect(band).connect(gain).connect(out)
    source.start(0, dice() * 3)
    return (level: number, tone = hz) => { gain.gain.setTargetAtTime(level, c.currentTime, .16); band.frequency.setTargetAtTime(tone, c.currentTime, .16) }
  }
  // Only the movement on screen drives these bands. No standing pump
  // note, insect call or daily timer under the quiet views.
  const rain = bed(2300, .5), leaves = bed(4200, 2.2), water = bed(620, .8)
  const cable = bed(168, .9), tyres = bed(380, .9)
  function note(from: number, to: number, level: number, length: number, pan: number, delay = 0, type: OscillatorType = 'sine') {
    const t = c.currentTime + delay, source = c.createOscillator(), gain = c.createGain(), side = c.createStereoPanner()
    source.type = type
    source.frequency.setValueAtTime(from, t); source.frequency.exponentialRampToValueAtTime(to, t + length)
    gain.gain.setValueAtTime(.00001, t); gain.gain.exponentialRampToValueAtTime(level * 1.96, t + Math.min(.02, length * .3))
    gain.gain.exponentialRampToValueAtTime(.00001, t + length)
    side.pan.value = pan
    source.connect(gain).connect(side).connect(out)
    source.start(t); source.stop(t + length + .02)
    source.onended = () => { source.disconnect(); gain.disconnect(); side.disconnect() }
  }
  function knock(hz: number, level: number, length: number, delay = 0) {
    const t = c.currentTime + delay, source = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = hiss; band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = 1.1
    gain.gain.setValueAtTime(.00001, t); gain.gain.exponentialRampToValueAtTime(level * 1.96, t + .006); gain.gain.exponentialRampToValueAtTime(.00001, t + length)
    source.connect(band).connect(gain).connect(out)
    source.start(t, dice() * 3); source.stop(t + length + .02)
    source.onended = () => { source.disconnect(); band.disconnect(); gain.disconnect() }
  }
  let foot = -1
  return {
    c,
    cue(kind: Cue) {
      if (kind === 'switch') { knock(2600, .2, .06); knock(420, .16, .14, .02) }
      else if (kind === 'door') { knock(900, .2, .1); note(880, 1320, .05, .16, .1, .05) }
      else if (kind === 'lid') { knock(260, .3, .2); knock(1300, .1, .08, .03) }
      else if (kind === 'chime') { note(988, 988, .07, .5, 0); note(784, 784, .07, .7, 0, .28) }
      else if (kind === 'soil') knock(420, .26, .36)
      else knock(700, .14, .3)
    },
    update(f: SoundFrame) {
      const wet = part(f.rain / 120), outside = f.inside ? .35 : 1
      rain(.004 * wet * outside)
      leaves(.001 * wet * outside)
      water(f.step === 'water' ? .004 + .006 * f.pump : 0)
      tyres(.014 * f.car, 290 + 120 * f.car)
      if (f.foot !== foot) { foot = f.foot; if (foot >= 0) { knock(foot % 2 ? 330 : 290, .13, .07); knock(1500, .02, .03, .02) } }
      cable(f.step === 'lift' || f.inside ? .018 * part(Math.abs(f.ride) / 2) : 0, 165 + 21 * Math.abs(f.ride))
    },
  }
}

export class CompoundSound {
  private bus: ReturnType<typeof ambience> | null = null
  private touched = false
  private paused = false
  private get quiet() { return this.paused || document.hidden || isWorldPaused() || getSiteBgmController().isMuted() || isWorldAudioMuted() }
  private sync = () => {
    if (this.quiet) { if (this.bus) void this.bus.c.suspend().catch(() => {}); return }
    if (!this.touched || typeof AudioContext === 'undefined') return
    try {
      this.bus ??= ambience(new AudioContext({ latencyHint: 'interactive' }))
      void this.bus.c.resume().catch(() => {})
    } catch {
      // Sound is a bonus. Some browsers refuse it.
    }
  }
  listen() {
    const unlock = (e: Event) => { if (e.isTrusted) { this.touched = true; this.sync() } }
    const off = subscribeWorldPlayback({ onResume: this.sync, onPause: this.sync }), stop = getSiteBgmController().subscribe(this.sync)
    for (const kind of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(kind, unlock, true)
    document.addEventListener('visibilitychange', this.sync)
    return () => {
      off(); stop()
      for (const kind of ['pointerdown', 'pointerup', 'keydown']) document.removeEventListener(kind, unlock, true)
      document.removeEventListener('visibilitychange', this.sync)
      if (this.bus) void this.bus.c.close().catch(() => {})
      this.bus = null; this.touched = false
    }
  }
  update(f: SoundFrame) {
    if (this.paused !== f.paused) { this.paused = f.paused; this.sync() }
    if (!this.quiet && this.bus?.c.state === 'running') this.bus.update(f)
  }
  cue(kind: Cue) { if (!this.quiet && this.bus?.c.state === 'running') this.bus.cue(kind) }
}
export function useCompoundSound() {
  const [audio] = useState(() => new CompoundSound())
  useEffect(() => audio.listen(), [audio])
  return audio
}
