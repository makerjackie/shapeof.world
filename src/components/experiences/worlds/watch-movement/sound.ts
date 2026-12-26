import { useEffect, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { impacts, strike, type Voice } from './impacts'
import { SPRING_TURNS, type Settings, type WatchState } from './model'
import type { Act } from './share'

class Ticker {
  private context: AudioContext | null = null
  private sounds = new Map<string, AudioBuffer>()
  private last = -1

  unlock(confirm = false) {
    if (typeof AudioContext === 'undefined' || document.hidden || isWorldAudioMuted() || isWorldPaused()) return
    const c = this.context ??= new AudioContext({ latencyHint: 'interactive' })
    if (!confirm && c.state === 'running') return
    void c.resume().then(() => { if (confirm && this.context === c) this.hit('seat', true) }).catch(() => {})
  }
  close() {
    void this.context?.close().catch(() => {})
    this.context = null
    this.sounds.clear()
    this.last = -1
  }
  visible() {
    if (document.hidden) void this.context?.suspend().catch(() => {})
    else if (this.context) void this.context.resume().catch(() => {})
  }
  private hit(voice: Voice, high: boolean, delay = 0) {
    const c = this.context
    if (!c || c.state !== 'running' || document.hidden || isWorldPaused() || isWorldAudioMuted()) return
    const key = voice + Number(high)
    let sound = this.sounds.get(key)
    if (!sound) {
      sound = c.createBuffer(1, Math.ceil(c.sampleRate * .099), c.sampleRate)
      strike(voice, high, sound.getChannelData(0), c.sampleRate)
      this.sounds.set(key, sound)
    }
    const source = c.createBufferSource()
    source.buffer = sound
    source.connect(c.destination)
    source.start(c.currentTime + delay)
    source.onended = () => source.disconnect()
  }

  beat(before: WatchState, after: WatchState, settings: Settings, dt: number) {
    if (!this.context) return
    for (const e of impacts(before, after, settings)) this.hit(e.contact, e.side === 'entry', e.fraction * dt)
  }

  /** Consecutive teeth for winding. For deliberately sped-up demonstrations
   * count a readable set of divisions over the motion rather than 8 × 43,200 ticks. */
  demo(act: Act, from: number, to: number, dt: number) {
    if (!this.context || !act.to && !act.from) return
    const { kind } = act
    const teeth = kind === 'wind' ? 80 * SPRING_TURNS : kind === 'open' ? 16
      : kind === 'run' ? (act.to < 100 ? 60 : 120) / act.to : 164 / Math.max(.01, act.from - act.to)
    const a = from * teeth, b = to * teeth
    const taps = Math.min(6, Math.abs(Math.floor(b) - Math.floor(a)))
    for (let i = 0; i < taps; i++) {
      const t = (i + .5) / taps, high = (Math.floor(a) + i) % 2 === 0
      this.hit(kind === 'wind' ? 'ratchet' : kind === 'open' ? 'set' : 'gear', high, t * dt)
    }
    if (act.t === 1) this.hit('seat', to > from, dt)
  }

  handle(kind: 'ratchet' | 'set' | 'seat', high = false) {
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
      if (event.target instanceof Element && event.target.closest('.wk-tools [aria-pressed]')) return
      ticker.unlock()
    }
    const visible = () => ticker.visible()
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('pointerup', unlock, true)
    window.addEventListener('keydown', unlock, true)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('pointerup', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      document.removeEventListener('visibilitychange', visible)
      ticker.close()
    }
  }, [muted, ticker])
  const toggle = () => { if (toggleMuted()) ticker.close(); else ticker.unlock(true) }
  return { ticker, sound: !muted, toggle }
}
