import { useEffect, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

export type Cue = 'pick' | 'gather' | 'draw' | 'edit' | 'back'

/** Event sonification. Frequencies represent the selected index or probability.
 * No loop, playback recording, external audio or clock driving the UI. */
export function contour(cue: Cue, value: number) {
  const n = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  switch (cue) {
    case 'pick': return { from: 510 + 380 * n, to: 430 + 260 * n, end: .082 }
    case 'gather': return { from: 165 + 110 * n, to: 430, end: .19 }
    case 'draw': return { from: 325, to: 615 + 440 * n, end: .225 }
    case 'back': return { from: 430, to: 220, end: .13 }
    case 'edit': return { from: 315 + 395 * n, to: 265 + 280 * n, end: .054 }
  }
}

class Sonifier {
  private ctx: AudioContext | null = null
  private active = new Set<OscillatorNode>()
  private last = -1

  unlock() {
    if (typeof AudioContext === 'undefined' || document.hidden || isWorldAudioMuted() || isWorldPaused()) return
    try {
      const ctx = this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    } catch { /* Keep every gesture functional without an audio device. */ }
  }

  play(cue: Cue, value = .5) {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed' || document.hidden || isWorldAudioMuted() || isWorldPaused()) return
    const t = ctx.currentTime
    if (cue === 'edit' && t - this.last < .085) return
    this.last = t
    const { from, to, end } = contour(cue, value)
    const emit = (a: number, b: number, gain: number, length: number) => {
      while (this.active.size >= 6) {
        const oldest = this.active.values().next().value!
        this.active.delete(oldest)
        oldest.stop()
      }
      const osc = ctx.createOscillator(), amp = ctx.createGain()
      this.active.add(osc)
      osc.type = 'sine'
      osc.frequency.setValueAtTime(a, t)
      osc.frequency.exponentialRampToValueAtTime(b, t + length * .66)
      amp.gain.setValueAtTime(0, t)
      amp.gain.linearRampToValueAtTime(gain, t + .005)
      amp.gain.exponentialRampToValueAtTime(.00001, t + length)
      osc.connect(amp).connect(ctx.destination)
      osc.onended = () => { this.active.delete(osc); osc.disconnect(); amp.disconnect() }
      osc.start(t)
      osc.stop(t + length + .005)
    }
    emit(from, to, cue === 'edit' ? .032 : .06, end)
    if (cue === 'gather') emit(740, to, .033, end)
    if (cue === 'draw') emit(from * 2.72, to * 1.73, .018, end * .48)
  }

  close() {
    const ctx = this.ctx
    this.ctx = null
    this.last = -1
    for (const osc of this.active) { osc.stop(); osc.disconnect() }
    this.active.clear()
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
  }
}

export function useSonifier() {
  const { muted, toggleMuted } = useSiteBgm()
  const [cues] = useState(() => new Sonifier())
  useEffect(() => {
    if (muted) { cues.close(); return }
    const activate = (e: Event) => {
      if (!e.isTrusted || !(e.target instanceof Element)) return
      if (e.target.closest('.ds41, .dsp, .wk-steps, .wk-tools, .ds41-tools, .experience-cinema-toggle') ||
        (e instanceof KeyboardEvent && e.target === document.body && ['ArrowLeft', 'ArrowRight', ' '].includes(e.key))) cues.unlock()
    }
    const close = () => cues.close()
    const visibility = () => { if (document.hidden) close() }
    window.addEventListener('pointerdown', activate, true)
    window.addEventListener('pointerup', activate, true)
    window.addEventListener('keydown', activate, true)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', close)
    const off = subscribeWorldPlayback({ onPause: close })
    return () => {
      window.removeEventListener('pointerdown', activate, true)
      window.removeEventListener('pointerup', activate, true)
      window.removeEventListener('keydown', activate, true)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', close)
      off()
      close()
    }
  }, [cues, muted])
  const toggle = () => {
    if (toggleMuted()) cues.close()
    else { cues.unlock(); cues.play('pick') }
  }
  return { muted, cues, toggle }
}
