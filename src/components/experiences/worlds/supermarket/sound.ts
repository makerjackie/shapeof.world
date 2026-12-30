import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

export type MarketCue = 'pick' | 'place' | 'tick' | 'cut'

const rate = 24000
const tau = Math.PI * 2
const limit = (x: number) => Math.min(1, Math.max(0, x))
const noise = () => Math.random() * 2 - 1
const duration: Record<MarketCue, number> = {
  pick: 0.29,
  place: 0.33,
  tick: 0.13,
  cut: 0.73,
}

/** Original Foley. A contact excites damped modes of a material, a scrape
 * excites filtered noise. Render once on first use, then retrigger the buffer. */
function detail(c: AudioContext, cue: MarketCue) {
  const buffer = c.createBuffer(1, Math.ceil(rate * duration[cue]), rate)
  const data = buffer.getChannelData(0)
  function ring(at: number, length: number, hz: number, level: number, glide = 0) {
    const first = Math.round(rate * at)
    for (let i = 0; i < rate * length && first + i < data.length; i++) {
      const t = i / rate,
        p = t / length
      data[first + i] += Math.sin(tau * (hz + glide * p * 0.5) * t) * level * Math.exp(-6 * p)
    }
  }
  function brush(at: number, length: number, level: number, brightness: number, peak = 0.07) {
    const first = Math.round(rate * at)
    let lo = 0,
      hi = 0
    for (let i = 0; i < rate * length && first + i < data.length; i++) {
      const p = i / (rate * length)
      lo += (noise() - lo) * brightness
      hi += (lo - hi) * brightness * 0.22
      const a = p < peak ? p / peak : (1 - p) / (1 - peak)
      data[first + i] += (lo - hi) * a * a * level
    }
  }
  function bump(at: number, hz: number, level: number) {
    ring(at, 0.18, hz, level, -hz * 0.24)
    ring(at, 0.086, hz * 2.41, level * 0.34)
    brush(at, 0.073, level * 0.79, 0.48)
  }
  switch (cue) {
    case 'pick':
      // Fingers squeeze the coated paper, then the carton slides over the lip.
      brush(0, 0.054, 0.18, 0.7)
      ring(0.021, 0.055, 285, 0.097, 86)
      brush(0.031, 0.197, 0.31, 0.39, 0.43)
      brush(0.123, 0.073, 0.097, 0.88)
      ring(0.141, 0.085, 427, 0.059, -58)
      break
    case 'place':
      bump(0, 119, 0.36)
      ring(0.015, 0.202, 395, 0.051)
      brush(0.062, 0.135, 0.14, 0.66, 0.28)
      break
    case 'tick':
      ring(0, 0.063, 694, 0.131, -195)
      brush(0, 0.027, 0.15, 0.61)
      break
    case 'cut':
      brush(0, 0.57, 0.43, 0.097, 0.54)
      brush(0.147, 0.408, 0.14, 0.42, 0.51)
      bump(0.458, 143, 0.211)
      break
  }
  // Short early reflections from counter, floor and the opposite aisle.
  for (let i = data.length - 1; i >= 0; i--) {
    data[i] += 0.12 * (data[i - 421] || 0) + 0.074 * (data[i - 813] || 0) + 0.042 * (data[i - 1253] || 0)
  }
  return buffer
}

/** Long, decorrelated bands with independently drifting filter centres.
 * No recorded speech, repeating footsteps or canned scanner loop. */
function environment(c: AudioContext, master: GainNode) {
  const bed = c.createBuffer(2, rate * 7, rate)
  for (let channel = 0; channel < 2; channel++) {
    const d = bed.getChannelData(channel)
    for (let i = 0; i < d.length; i++) d[i] = noise()
  }
  function bus() {
    const g = c.createGain()
    g.gain.value = 0
    g.connect(master)
    return g
  }
  function wave(target: AudioNode | AudioParam, hz: number, volume: number) {
    const oscillator = c.createOscillator(),
      amp = c.createGain()
    oscillator.frequency.value = hz
    amp.gain.value = volume
    oscillator.connect(amp)
    if ('setValueAtTime' in target) amp.connect(target)
    else amp.connect(target)
    oscillator.start()
  }
  function band(target: AudioNode, hz: number, q: number, level: number, speed: number) {
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain()
    source.buffer = bed
    source.loop = true
    source.playbackRate.value = speed
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    gain.gain.value = level
    source.connect(filter).connect(gain).connect(target)
    source.start(0, Math.random() * 6)
    return { filter, gain, source }
  }
  const cold = bus(),
    crowd = bus()
  const vent = band(cold, 410, 0.88, 0.136, 0.94)
  wave(vent.filter.frequency, 0.096, 32)
  wave(cold, 94.72, 0.022)
  wave(cold, 189.9, 0.008)
  wave(cold, 282.65, 0.003)
  const low = band(crowd, 447, 2.1, 0.187, 0.719)
  const high = band(crowd, 1335, 3.4, 0.067, 1.139)
  wave(low.filter.frequency, 0.223, 83)
  wave(high.filter.frequency, 0.479, 187)
  wave(low.gain.gain, 0.339, 0.038)
  wave(high.gain.gain, 0.103, 0.021)
  const levels = [cold.gain, crowd.gain]
  const last = [-1, -1]
  return (values: number[]) => {
    const t = c.currentTime
    for (let i = 0; i < levels.length; i++) {
      if (values[i] === last[i]) continue
      const level = levels[i],
        value = (last[i] = values[i])
      level.cancelScheduledValues(t)
      level.setTargetAtTime(value, t, 0.21)
      if (value === 0) level.setValueAtTime(0, t + 1.25)
    }
  }
}

const blocked = () => document.hidden || isWorldAudioMuted() || isWorldPaused() || getSiteBgmController().isMuted()

export class MarketSound {
  private context?: AudioContext
  private master?: GainNode
  private blend?: ReturnType<typeof environment>
  private levels = [0.3, 0.2]
  private nextMix = 0
  private buffers = new Map<MarketCue, AudioBuffer>()
  private last = new Map<MarketCue, number>()

  unlock(confirm = false) {
    if (typeof AudioContext === 'undefined' || blocked()) return
    if (!this.context) {
      try {
        const c = (this.context = new AudioContext({ latencyHint: 'interactive' }))
        const master = (this.master = c.createGain())
        master.gain.value = 0.69
        master.connect(c.destination)
        this.blend = environment(c, master)
        this.blend(this.levels)
      } catch {
        // The rest of the world remains usable if the browser denies audio.
        this.close()
        return
      }
    }
    const c = this.context
    if (!confirm && c.state === 'running') return
    void c
      .resume()
      .then(() => {
        if (confirm && c === this.context) this.play('tick')
      })
      .catch(() => {})
  }

  visibility() {
    if (!this.context) return
    if (blocked()) void this.context.suspend().catch(() => {})
    else this.unlock()
  }

  /** Safe every frame. Preserve the requested mix before the first gesture. */
  mix(cold: number, crowd: number) {
    this.levels[0] = limit(cold)
    this.levels[1] = limit(crowd)
    const c = this.context
    if (!c || c.state !== 'running') return
    if (c.currentTime < this.nextMix) return
    this.nextMix = c.currentTime + 0.04
    this.blend?.(this.levels)
  }

  play(cue: MarketCue, gain = 1, pan = 0) {
    if ((cue === 'place' || cue === 'pick') && gain > 0.5) haptic(cue === 'place' ? 'tap' : 'tick', gain)
    const c = this.context
    if (!c || !this.master || blocked() || gain <= 0) return
    const now = c.currentTime
    const minGap = cue === 'tick' ? 0.032 : 0.09
    if (now - (this.last.get(cue) ?? -1) < minGap) return
    this.last.set(cue, now)
    let buffer = this.buffers.get(cue)
    if (!buffer) this.buffers.set(cue, (buffer = detail(c, cue)))
    const src = c.createBufferSource(),
      amp = c.createGain(),
      position = c.createStereoPanner()
    src.buffer = buffer
    src.playbackRate.value = cue === 'tick' ? 1 : 1 + noise() * 0.048
    amp.gain.value = limit(gain)
    position.pan.value = Math.max(-1, Math.min(1, pan))
    src.connect(amp).connect(position).connect(this.master)
    src.onended = () => {
      src.disconnect()
      amp.disconnect()
      position.disconnect()
    }
    src.start()
  }

  close() {
    this.master?.disconnect()
    void this.context?.close().catch(() => {})
    this.context = this.master = this.blend = undefined
    this.buffers.clear()
    this.last.clear()
    this.nextMix = 0
  }
}

/** The shell's speaker controls every layer of the store.
 * A route change alone cannot start audio on the listener's device. */
export function useMarketSound() {
  const [audio] = useState(() => new MarketSound())
  useEffect(() => {
    const site = getSiteBgmController()
    let wasMuted = site.isMuted()
    const sync = () => {
      if (site.isActive()) site.yieldPlayback()
      if (site.isMuted()) audio.close()
      else if (wasMuted) audio.unlock(true)
      wasMuted = site.isMuted()
    }
    sync()
    const unsubscribe = site.subscribe(sync)
    const gesture = (event: Event) => {
      if (event.isTrusted) audio.unlock()
    }
    const visible = () => audio.visibility()
    const unsubscribePause = subscribeWorldPlayback({ onPause: visible, onResume: visible })
    window.addEventListener('pointerdown', gesture, true)
    window.addEventListener('pointerup', gesture, true)
    window.addEventListener('keydown', gesture, true)
    document.addEventListener('visibilitychange', visible)
    return () => {
      unsubscribe()
      unsubscribePause()
      window.removeEventListener('pointerdown', gesture, true)
      window.removeEventListener('pointerup', gesture, true)
      window.removeEventListener('keydown', gesture, true)
      document.removeEventListener('visibilitychange', visible)
      audio.close()
    }
  }, [audio])
  return { audio }
}
