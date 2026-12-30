import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { impacts, type Voice } from './impacts'
import { SPRING_TURNS, type Settings, type WatchState } from './model'
import type { Act } from './share'

export class Ticker {
  private context: AudioContext | null = null
  private bank = new SoundBank(recordings)
  private revision = 0
  private last = -1

  unlock(confirm = false) {
    if (typeof AudioContext === 'undefined' || document.hidden || isWorldAudioMuted() || isWorldPaused()) return
    try {
      this.context ??= new AudioContext({ latencyHint: 'interactive' })
    } catch { return } // An unavailable output must not block the mechanism.
    const c = this.context, revision = this.revision
    this.bank.open(c)
    if (!confirm && c.state === 'running') return
    void c.resume().then(() => {
      if (confirm && this.context === c && this.revision === revision) this.hit('seat', true)
    }).catch(() => {})
  }
  /** Suspending Web Audio freezes its queue. Drop even future contacts before
   * changing the watch, so a resumed tab never plays a leftover tick. */
  quiet() {
    this.revision++
    this.bank.stop()
  }
  close() {
    this.quiet()
    void this.context?.close().catch(() => {})
    this.context = null
    this.bank.close()
    this.last = -1
  }
  suspend() {
    this.quiet()
    void this.context?.suspend().catch(() => {})
  }
  visible() {
    if (document.hidden || isWorldPaused() || isWorldAudioMuted()) this.suspend()
    else if (this.context) void this.context.resume().catch(() => {})
  }
  private hit(voice: Voice, high: boolean, at?: number) {
    const c = this.context
    if (!c || c.state !== 'running' || document.hidden || isWorldPaused() || isWorldAudioMuted()) return
    const name = voice === 'ratchet' || voice === 'set' ? 'ratchet' : voice === 'seat' ? 'seat' : 'tick'
    // The escapement has three contacts for each beat. Release and impulse
    // are quieter than lock. Fast demonstrations must never stack full ticks.
    const level = voice === 'unlock' ? .14 : voice === 'impulse' ? .21 : voice === 'gear' ? .28
      : voice === 'lock' ? .61 : at && voice !== 'seat' ? .31 : .91
    this.bank.play(name, level, high ? 1.04 : .96, (at ?? c.currentTime) - c.currentTime)
  }

  beat(before: WatchState, after: WatchState, settings: Settings, dt: number) {
    if (!this.context) return
    const now = this.context.currentTime
    for (const e of impacts(before, after, settings)) this.hit(e.contact, e.side === 'entry', now + e.fraction * Math.min(dt, .012))
  }

  /** A single step jumps to a landing. No burst of intermediate contacts. */
  land(entry: boolean) { this.hit('lock', entry) }

  /** Consecutive teeth for winding. For deliberately sped-up demonstrations
   * count a readable set of divisions over the motion rather than 8 × 43,200 ticks. */
  demo(act: Act, from: number, to: number, dt: number) {
    if (!act.to && !act.from) return
    if (act.t === 1) haptic('tap')
    if (!this.context) return
    const { kind } = act, now = this.context.currentTime
    const teeth = kind === 'wind' ? 80 * SPRING_TURNS : kind === 'open' ? 16
      : kind === 'run' ? (act.to < 100 ? 60 : 120) / act.to : 164 / Math.max(.01, act.from - act.to)
    const a = from * teeth, b = to * teeth
    const taps = Math.min(6, Math.abs(Math.floor(b) - Math.floor(a)))
    for (let i = 0; i < taps; i++) {
      const t = (i + .5) / taps, high = (Math.floor(a) + i) % 2 === 0
      this.hit(kind === 'wind' ? 'ratchet' : kind === 'open' ? 'set' : 'gear', high, now + t * Math.min(dt, .012))
    }
    if (act.t === 1) this.hit('seat', to > from, now + Math.min(dt, .012))
  }

  handle(kind: 'ratchet' | 'set' | 'seat', high = false) {
    haptic(kind === 'seat' ? 'tap' : 'tick', .7)
    const c = this.context
    if (!c || c.currentTime - this.last < .026) return
    this.last = c.currentTime
    this.hit(kind, high)
  }
}

/** The sound button and the rest of the site have one mute preference.
 * A visit from a shared link cannot unlock audio on the recipient's behalf. */
export function useTicker() {
  const { muted, toggleMuted } = useSiteBgm()
  const [ticker] = useState(() => new Ticker())
  useEffect(() => {
    if (muted) { ticker.close(); return }
    const unlock = (event: Event) => {
      if (!event.isTrusted) return
      if (event.target instanceof Element && event.target.closest('.wk-tools [aria-pressed]')) return
      ticker.unlock()
    }
    const visible = () => ticker.visible()
    const suspend = () => ticker.suspend()
    const unsubscribe = subscribeWorldPlayback({ onPause: suspend, onResume: visible })
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('pointerup', unlock, true)
    window.addEventListener('keydown', unlock, true)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      unsubscribe()
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('pointerup', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('pageshow', visible)
      document.removeEventListener('visibilitychange', visible)
      ticker.close()
    }
  }, [muted, ticker])
  const toggle = () => { if (toggleMuted()) ticker.close(); else ticker.unlock(true) }
  return { ticker, sound: !muted, toggle }
}
