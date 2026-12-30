import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { useEffect, useRef } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { Heard } from './faults'
import { heapAt, type Live } from './model'

export class Knocks {
  private c: AudioContext | null = null
  private out: GainNode | null = null
  private bank = new SoundBank(recordings, {}, 2)
  private on = false
  private closed = false
  private had: Heard = { ring: false, tap: 0, crack: 0, fall: 0, pull: 0 }
  private nextRing = 0
  private lastTap = 0
  private lastStep = ''
  private ratchet = 0
  private lastClick = -1
  private lastWeight = 0
  private lastCount = 0
  private pulled = false
  private autofocus: Live['af'] = null
  private resumeQuietly = false
  private pending = new Map<AudioScheduledSourceNode, () => void>()

  /** Suspending a context freezes its clock, including notes which haven't
   * started yet. Remove those voices before changing experiments or muting. */
  private track(source: AudioScheduledSourceNode, ...chain: AudioNode[]) {
    const release = () => {
      source.onended = null
      source.disconnect()
      for (const node of chain) node.disconnect()
      this.pending.delete(source)
    }
    this.pending.set(source, release)
    source.onended = release
  }
  private quiet() {
    for (const [source, release] of this.pending) {
      source.stop()
      release()
    }
    this.bank.stop()
    this.nextRing = 0
  }

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.c) { const c = this.c = new window.AudioContext(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination) }
    this.bank.open(this.c)
    // A preceding suspend may still be in flight, even if state says running.
    if (!this.on || this.c.state !== 'running') void this.c.resume().catch(() => {})
    this.setOn(true)
  }
  setOn(on: boolean) {
    if (this.on === on) return
    this.on = on
    if (this.c && this.out) {
      const t = this.c.currentTime
      this.out.gain.cancelScheduledValues(t)
      if (on) this.out.gain.setTargetAtTime(.54, t, .028)
      else {
        this.resumeQuietly = true
        this.quiet()
        this.out.gain.setValueAtTime(0, t)
        void this.c.suspend().catch(() => {})
      }
    }
  }
  private note(f: number, at: number, long: number, much: number, type: OscillatorType = 'sine') {
    const c = this.c!, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.value = f
    g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(Math.min(.56, .097 + 2.92 * much), at + .006)
    g.gain.exponentialRampToValueAtTime(much, at + long * .46)
    g.gain.exponentialRampToValueAtTime(.0001, at + long)
    o.connect(g).connect(this.out!)
    this.track(o, g)
    o.start(at); o.stop(at + long + .02)
  }
  /** Compares what happened on the phone with last time and plays the difference. */
  follow(now: Heard, l: Live) {
    const was = this.had, c = this.c
    this.had = { ...now }
    const canPlay = !!c && this.on && c.state === 'running'
    const t = c?.currentTime ?? performance.now() * .001
    const resumed = this.resumeQuietly
    this.resumeQuietly = false
    const crack = l.mode === 'pull' && l.pull === 'k' && now.crack > was.crack
    const tap = now.tap > was.tap && (l.pull === 'k' || l.pull === 'in' || l.part === 'touch')
    if (crack) haptic('thud')
    else if (tap) haptic('tick')
    const hit = (kind: keyof typeof recordings, level = 1, rate = 1) => {
      if (resumed) return
      if (!crack && !tap) haptic(kind === 'part' ? 'tick' : 'tap', .34)
      if (canPlay) this.bank.play(kind, level, rate)
    }
    const mode = l.mode === 'open' ? l.part ?? 'open' : l.mode === 'pull' ? 'pull-' + l.pull : l.mode === 'rock' ? l.rock : 'weigh'
    const wind = l.mode === 'rock', level = l.af === 'out' || l.seat < 1 ? 0 : l.part ? l.drive : l.apart
    const pile = wind ? l.ore : l.mode === 'weigh' ? heapAt(l.walk) : -1
    const changedPile = !!this.lastStep && pile >= 0 && (pile !== this.lastWeight || Math.abs(l.phones - this.lastCount) >= 5)
    if (mode !== this.lastStep || this.autofocus !== l.af || changedPile || (l.mode === 'pull' && this.pulled !== l.gone)) {
      this.quiet()
      this.autofocus = l.af
    }
    if (mode !== this.lastStep) {
      if (this.lastStep && !changedPile && !tap && !now.ring && now.crack === was.crack && now.fall === was.fall && now.pull === was.pull) hit(wind || l.mode === 'weigh' ? 'pan' : 'part', .93)
      this.lastStep = mode; this.ratchet = Math.round(level * 15)
      this.lastWeight = pile; this.lastCount = l.phones
      this.pulled = false
    }
    const notch = Math.round(level * 15)
    if (resumed) {
      // A slider, refit or pile change made
      // while muted must not replay as a new action after unmuting.
      this.pulled = l.mode === 'pull' && l.gone
      this.ratchet = notch
      this.lastWeight = pile
      this.lastCount = l.phones
    }
    if (l.mode === 'open' && notch !== this.ratchet && t > this.lastClick + .15) {
      const end = notch === 0 || notch === 15
      hit(end ? 'shell' : 'part', end ? 1 : .92, .9 + notch * .013)
      this.ratchet = notch; this.lastClick = t
    }
    if (l.mode === 'pull') {
      if (!l.gone && this.pulled) hit('shell')
      this.pulled = l.gone
    }
    if (changedPile) {
      hit('pan', .96, wind ? .78 : 1)
      this.lastWeight = pile
      this.lastCount = l.phones
    }
    const pull = l.mode === 'pull' ? l.pull : null
    if (canPlay && pull === 'nd' && now.ring && !l.gone && c.currentTime > this.nextRing) {
      const start = c.currentTime + .007
      this.nextRing = start + .52
      ;[659.25, 830.6, 987.77].forEach((f, i) => this.note(f, start + i * .085, .42, .073))
      this.note(152, start, .30, .06, 'sawtooth')
    }
    if (crack) hit('break')
    else if (pull === 'sn' && now.fall > was.fall) hit('pan', 1, 1.08)
    else if ((pull === 'k' || pull === 'in' || l.part === 'touch') && now.tap > was.tap && t > this.lastTap + .05) {
      this.lastTap = t
      hit('shell')
    } else if (pull && now.pull > was.pull) hit('part')
  }
  dispose() {
    if (this.closed) return
    this.closed = true; this.on = false
    this.quiet()
    this.bank.close()
    this.out?.disconnect()
    void this.c?.close().catch(() => {})
    this.c = null
  }
}

export function usePhoneSound(active: boolean) {
  const { muted } = useSiteBgm()
  const ref = useRef<Knocks | null>(null), tapped = useRef(false)
  useEffect(() => {
    const player = ref.current ??= new Knocks()
    const sync = () => {
      if (!active || muted || document.hidden || isWorldPaused() || isWorldAudioMuted()) { player.setOn(false); return }
      if (tapped.current) {
        try { player.start() } catch { /* Audio may be unavailable. */ }
      }
    }
    const gesture = (event: Event) => { if (event.isTrusted) { tapped.current = true; sync() } }
    sync()
    const unsubscribe = subscribeWorldPlayback({ onPause: sync, onResume: sync })
    document.addEventListener('pointerup', gesture, true); document.addEventListener('keydown', gesture, true)
    document.addEventListener('visibilitychange', sync)
    return () => {
      unsubscribe(); document.removeEventListener('visibilitychange', sync)
      document.removeEventListener('pointerup', gesture, true); document.removeEventListener('keydown', gesture, true)
    }
  }, [active, muted])
  useEffect(() => () => { ref.current?.dispose(); ref.current = null }, [])
  return ref
}
