/** The typewriter that printed for the computer: keys, the paper moving up a notch, and the bell at the end of a run. All worked out here, no recordings. */
import { useEffect, useState } from 'react'

import { haptic } from '~/lib/app-bridge'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

type Voice = 'key' | 'notch' | 'bell'
const LENGTH: Record<Voice, number> = { key: .13, notch: .07, bell: 1.3 }

/** Fills `out` with one sound. `kind` makes each of a few keys a little different. */
export function strike(voice: Voice, kind: number, out: Float32Array, rate: number) {
  let seed = 7919 * (kind + 1), low = 0, band = 0
  const noise = () => { seed = seed * 16807 % 2147483647; return seed / 1073741823.5 - 1 }
  const TAU = Math.PI * 2, tune = 1 + (kind % 5 - 2) * .045
  for (let i = 0; i < out.length; i += 1) {
    const t = i / rate, n = noise()
    let v = 0
    if (voice === 'bell') {
      for (const [f, a, d] of [[2093, .5, .34], [4270, .22, .17], [6510, .1, .08]]) v += Math.sin(TAU * f * t) * a * Math.exp(-t / d)
      v *= Math.min(1, t * 900)
    } else {
      // A steel type bar on a rubber roller: a sharp tick, a woody body, and a second small knock as the bar falls back.
      low += (n - low) * (voice === 'key' ? .5 : .3); band += (low - band) * .09
      const hit = (from: number, size: number) => t < from ? 0 : size * ((low - band) * Math.exp(-(t - from) * (voice === 'key' ? 310 : 420)) * 1.5
        + Math.sin(TAU * (voice === 'key' ? 186 : 420) * tune * (t - from)) * Math.exp(-(t - from) * 92) * .55
        + Math.sin(TAU * 1730 * tune * (t - from)) * Math.exp(-(t - from) * 210) * .16)
      v = voice === 'key' ? hit(0, 1) + hit(.047, .26) : hit(0, .5)
    }
    out[i] = v * Math.min(1, (out.length - i) / (rate * .01))
  }
}

const quiet = () => document.hidden || isWorldPaused() || isWorldAudioMuted()

export class Typewriter {
  private context: AudioContext | null = null
  private sounds = new Map<string, AudioBuffer>()
  private sources = new Set<AudioBufferSourceNode>()
  private turn = 0
  private last = 0

  unlock(confirm = false) {
    if (typeof AudioContext === 'undefined' || quiet()) return
    try { this.context ??= new AudioContext({ latencyHint: 'interactive' }) } catch { return }
    const c = this.context
    if (!confirm && c.state === 'running') return
    void c.resume().then(() => { if (confirm && this.context === c) this.play('key') }).catch(() => {})
  }
  play(voice: Voice, level = 1) {
    if (voice === 'key' && level === 1) haptic('tick', .7)
    const c = this.context
    if (!c || c.state !== 'running' || quiet()) return
    if (voice !== 'bell' && c.currentTime - this.last < .045) return
    this.last = c.currentTime; this.turn += 1
    const kind = voice === 'key' ? this.turn * 7 % 5 : 0, name = voice + kind
    let sound = this.sounds.get(name)
    if (!sound) { sound = c.createBuffer(1, Math.ceil(c.sampleRate * LENGTH[voice]), c.sampleRate); strike(voice, kind, sound.getChannelData(0), c.sampleRate); this.sounds.set(name, sound) }
    const source = c.createBufferSource(), gain = c.createGain()
    gain.gain.value = level * (voice === 'bell' ? .05 : .16); source.buffer = sound; source.connect(gain).connect(c.destination); source.start()
    this.sources.add(source); source.onended = () => { this.sources.delete(source); source.disconnect(); gain.disconnect() }
  }
  hush() { for (const s of this.sources) { s.onended = null; s.stop(); s.disconnect() } this.sources.clear(); void this.context?.suspend().catch(() => {}) }
  back() { if (quiet()) this.hush(); else void this.context?.resume().catch(() => {}) }
  close() { this.hush(); void this.context?.close().catch(() => {}); this.context = null; this.sounds.clear() }
}

/** The sound button and the rest of the site share one setting. Nothing sounds before the visitor has touched the page. */
export function useTypewriter() {
  const { muted, toggleMuted } = useSiteBgm(), [typewriter] = useState(() => new Typewriter())
  useEffect(() => {
    if (muted) { typewriter.close(); return }
    const unlock = (event: Event) => { if (event.isTrusted && !(event.target instanceof Element && event.target.closest('.wk-tools [aria-pressed]'))) typewriter.unlock() }
    const back = () => typewriter.back(), hush = () => typewriter.hush()
    const stop = subscribeWorldPlayback({ onPause: hush, onResume: back })
    const on: [EventTarget, string, EventListener, boolean?][] = [[window, 'pointerdown', unlock, true], [window, 'keydown', unlock, true], [window, 'pagehide', hush], [window, 'pageshow', back], [document, 'visibilitychange', back]]
    for (const [target, name, act, early] of on) target.addEventListener(name, act, early)
    return () => { stop(); for (const [target, name, act, early] of on) target.removeEventListener(name, act, early); typewriter.close() }
  }, [muted, typewriter])
  return { typewriter, sound: !muted, toggle: () => { if (toggleMuted()) typewriter.close(); else typewriter.unlock(true) } }
}
