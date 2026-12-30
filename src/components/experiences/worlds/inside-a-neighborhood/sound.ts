import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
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

/** Birds at dawn, cicadas in the afternoon, crickets at night, and the machines in between.
 * All of it is synthesised here; there are no recordings. */
function ambience(c: AudioContext) {
  const out = c.createGain(), soft = c.createDynamicsCompressor()
  soft.threshold.value = -16; soft.ratio.value = 4
  out.gain.value = 0
  out.gain.setTargetAtTime(.8, c.currentTime, .2)
  out.connect(soft).connect(c.destination)
  let seed = 7741
  const dice = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const hiss = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = dice() * 2 - 1
  const bed = (hz: number, q: number) => {
    const source = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = hiss; source.loop = true
    band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = q
    gain.gain.value = 0
    source.connect(band).connect(gain).connect(out)
    source.start(0, dice() * 3)
    return (level: number, tone = hz) => { gain.gain.setTargetAtTime(level, c.currentTime, .16); band.frequency.setTargetAtTime(tone, c.currentTime, .16) }
  }
  const hum = (hz: number) => {
    const source = c.createOscillator(), gain = c.createGain()
    source.type = 'triangle'; source.frequency.value = hz; gain.gain.value = 0
    source.connect(gain).connect(out); source.start()
    return (level: number, tone = hz) => { gain.gain.setTargetAtTime(level, c.currentTime, .14); source.frequency.setTargetAtTime(tone, c.currentTime, .14) }
  }
  const wind = bed(310, .6), town = bed(150, .7), rain = bed(2300, .5), leaves = bed(4200, 2.2), water = bed(620, .8), pump = hum(98), cable = hum(61), motor = hum(130), tyres = bed(380, .9)
  function note(from: number, to: number, level: number, length: number, pan: number, delay = 0, type: OscillatorType = 'sine') {
    const t = c.currentTime + delay, source = c.createOscillator(), gain = c.createGain(), side = c.createStereoPanner()
    source.type = type
    source.frequency.setValueAtTime(from, t); source.frequency.exponentialRampToValueAtTime(to, t + length)
    gain.gain.setValueAtTime(.00001, t); gain.gain.exponentialRampToValueAtTime(level, t + Math.min(.02, length * .3))
    gain.gain.exponentialRampToValueAtTime(.00001, t + length)
    side.pan.value = pan
    source.connect(gain).connect(side).connect(out)
    source.start(t); source.stop(t + length + .02)
    source.onended = () => { source.disconnect(); gain.disconnect(); side.disconnect() }
  }
  function knock(hz: number, level: number, length: number, delay = 0) {
    const t = c.currentTime + delay, source = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain()
    source.buffer = hiss; band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = 1.1
    gain.gain.setValueAtTime(.00001, t); gain.gain.exponentialRampToValueAtTime(level, t + .006); gain.gain.exponentialRampToValueAtTime(.00001, t + length)
    source.connect(band).connect(gain).connect(out)
    source.start(t, dice() * 3); source.stop(t + length + .02)
    source.onended = () => { source.disconnect(); band.disconnect(); gain.disconnect() }
  }
  let bird = 0, bug = 0, foot = -1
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
      const h = f.hour, t = c.currentTime, wet = part(f.rain / 120), day = h > 6 && h < 19 ? 1 : 0, outside = f.inside ? .18 : 1
      wind((.03 + .02 * Math.sin(t * .23)) * outside)
      town((.02 + .035 * day) * outside)
      rain(.2 * wet * (f.inside ? .4 : 1)); leaves(.05 * wet * outside)
      water(f.step === 'water' ? .02 + .05 * f.pump : 0)
      pump(f.step === 'water' ? .035 * f.pump : 0, 60 + 40 * f.pump)
      motor(.016 * f.car, 130 + 70 * f.car); tyres(.05 * f.car)
      if (f.foot !== foot) { foot = f.foot; if (foot >= 0) { knock(foot % 2 ? 330 : 290, .13, .07); knock(1500, .02, .03, .02) } }
      cable(f.step === 'lift' || f.inside ? .05 * part(Math.abs(f.ride) / 2) : 0, 54 + 9 * Math.abs(f.ride))
      if (t > bird && wet < .05 && h > 5.4 && h < 18) {
        const early = h < 8.5, base = 2300 + dice() * 1700, pan = dice() * 1.6 - .8, n = 2 + Math.floor(dice() * 4)
        for (let i = 0; i < n; i++) note(base * (1 + dice() * .2), base * (.8 + dice() * .5), (early ? .026 : .012) * outside, .07 + dice() * .08, pan, i * (.1 + dice() * .05))
        bird = t + (early ? .5 : 2.4) + dice() * (early ? 1.6 : 4)
      }
      if (t > bug && wet < .05 && (h > 18.6 || h < 5)) {
        const pan = dice() * 1.6 - .8, base = 4100 + dice() * 500
        for (let i = 0; i < 3; i++) note(base, base * .99, .011 * outside, .045, pan, i * .07)
        bug = t + .35 + dice() * .7
      }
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
  cue(kind: Cue) {
    if (kind === 'switch' || kind === 'door' || kind === 'lid') haptic(kind === 'switch' ? 'tick' : 'tap')
    if (!this.quiet && this.bus?.c.state === 'running') this.bus.cue(kind)
  }
}
export function useCompoundSound() {
  const [audio] = useState(() => new CompoundSound())
  useEffect(() => audio.listen(), [audio])
  return audio
}
