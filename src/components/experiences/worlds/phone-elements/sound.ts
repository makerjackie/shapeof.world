/** Small sounds made on the spot, no recordings: a ringing phone, a knock on glass, glass breaking, parts raining on stone. */
import { useEffect, useRef } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { Heard } from './faults'
import { heapAt, type Live } from './model'

export class Knocks {
  private c: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null
  private on = false
  private closed = false
  private had: Heard = { ring: false, tap: 0, crack: 0, fall: 0, pull: 0 }
  private nextRing = 0
  private lastTap = 0
  private air?: BiquadFilterNode
  private airGain?: GainNode
  private room?: AudioBufferSourceNode
  private hum?: OscillatorNode
  private humGain?: GainNode
  private lastStep = ''
  private ratchet = 0
  private lastClick = 0
  private position = 0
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
    this.nextRing = 0
    this.position = -1
    if (this.c && this.humGain) {
      const t = this.c.currentTime
      this.humGain.gain.cancelScheduledValues(t)
      this.humGain.gain.setValueAtTime(0, t)
    }
  }

  // A quiet ventilation sound in the workshop becomes wind in the pit.
  // The transducer is silent unless an experiment supplies a signal.
  private ambience(c: AudioContext) {
    const room = this.room = c.createBufferSource(), air = this.air = c.createBiquadFilter()
    room.buffer = this.noise; room.loop = true
    air.type = 'bandpass'; air.frequency.value = 390; air.Q.value = .68
    this.airGain = c.createGain(); this.airGain.gain.value = .025
    room.connect(air).connect(this.airGain).connect(this.out!)
    room.start()
    this.hum = c.createOscillator(); this.hum.type = 'triangle'
    this.humGain = c.createGain(); this.humGain.gain.value = 0
    this.hum.connect(this.humGain).connect(this.out!)
    this.hum.start()
  }
  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.c) { const c = this.c = new window.AudioContext(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); const b = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.ambience(c) }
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
    g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(much, at + .006)
    g.gain.exponentialRampToValueAtTime(.0001, at + long)
    o.connect(g).connect(this.out!)
    this.track(o, g)
    o.start(at); o.stop(at + long + .02)
  }
  private hiss(at: number, long: number, much: number, freq: number, q: number) {
    const c = this.c!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(much, at); g.gain.exponentialRampToValueAtTime(.0001, at + long)
    s.connect(f).connect(g).connect(this.out!)
    this.track(s, f, g)
    s.start(at, Math.random() * .4, long)
  }
  /** Compares what happened on the phone with last time and plays the difference. */
  follow(now: Heard, l: Live) {
    const was = this.had, c = this.c
    this.had = { ...now }
    if (l.mode === 'pull' && l.pull === 'k' && now.crack > was.crack) haptic('thud'); else if (now.tap > was.tap && (l.pull === 'k' || l.pull === 'in' || l.part === 'touch')) haptic('tick')
    if (!c || !this.on || c.state !== 'running') return
    const t = c.currentTime + 0.01
    const resumed = this.resumeQuietly
    this.resumeQuietly = false
    const mode = l.mode === 'open' ? l.part ?? 'open' : l.mode === 'pull' ? 'pull-' + l.pull : l.mode === 'rock' ? l.rock : 'weigh'
    const pitch = l.part === 'motor' ? 152 : l.part === 'speaker' ? 265 : l.part === 'battery' ? 117 : 195
    const gain = l.part === 'motor' ? .097 * l.drive : l.part === 'speaker' ? .064 * l.drive :
      l.part === 'battery' ? .009 * Math.abs(1 - 2 * l.drive) : l.part === 'coil' ? .014 * l.drive : 0
    const wind = l.mode === 'rock', level = l.af === 'out' || l.seat < 1 ? 0 : l.part ? l.drive : l.apart
    const pile = wind ? l.ore : l.mode === 'weigh' ? heapAt(l.walk) : -1
    const changedPile = pile >= 0 && (pile !== this.lastWeight || Math.abs(l.phones - this.lastCount) >= 5)
    if (mode !== this.lastStep || this.autofocus !== l.af || changedPile || (l.mode === 'pull' && this.pulled !== l.gone)) {
      this.quiet()
      this.autofocus = l.af
    }
    if (mode !== this.lastStep) {
      this.air!.frequency.setTargetAtTime(wind ? 240 : 470, t, .44)
      this.airGain!.gain.setTargetAtTime(wind ? .073 : .023, t, .32)
      this.hum!.frequency.setTargetAtTime(pitch, t, .025)
      if (!resumed) {
        this.hiss(t, .15, .122, wind ? 520 : 1700, .85)
        this.note(wind ? 130 : 840, t, .11, .037, 'triangle')
      }
      this.lastStep = mode; this.ratchet = Math.round(level * 15)
      this.lastWeight = -1; this.lastCount = l.phones
      this.pulled = false; this.position = -1
    }
    if (Math.abs(gain - this.position) > .0001) {
      this.humGain!.gain.setTargetAtTime(gain, t, .034)
      this.position = gain
    }
    const notch = Math.round(level * 15)
    if (resumed) {
      // Keep the ongoing hum or call. A slider, refit or pile change made
      // while muted must not replay as a new action after unmuting.
      this.pulled = l.mode === 'pull' && l.gone
      this.ratchet = notch
      this.lastWeight = pile
      this.lastCount = l.phones
    }
    if (l.mode === 'open' && notch !== this.ratchet && t > this.lastClick + .044) {
      const end = notch === 0 || notch === 15
      this.hiss(t, end ? .079 : .039, end ? .20 : .094, l.part === 'camera' ? 3400 : 2240, 1.3)
      this.note(end ? 285 : 580 + notch * 14, t, end ? .17 : .05, end ? .085 : .025, 'triangle')
      this.ratchet = notch; this.lastClick = t
    }
    if (l.mode === 'pull') {
      if (!l.gone && this.pulled) { this.hiss(t, .26, .19, 900, 1.3); this.note(410, t + .16, .12, .04) }
      this.pulled = l.gone
    }
    if (pile >= 0) {
      const k = pile
      if (k !== this.lastWeight || Math.abs(l.phones - this.lastCount) >= 5) {
        for (let i = 0; i < 4; i++) {
          const at = t + Math.random() * .067
          this.hiss(at, .052, .077, wind ? 275 + Math.random() * 430 : 1460 + k * 89, 1.25)
        }
        this.note(wind ? 164 : 965 + k * 54, t, wind ? .12 : .22, .046, 'triangle')
        this.lastWeight = k; this.lastCount = l.phones
      }
    }
    const pull = l.mode === 'pull' ? l.pull : null
    if (pull === 'nd' && now.ring && !l.gone && t > this.nextRing) { this.nextRing = t + 0.52; [659.25, 830.6, 987.77].forEach((f, i) => this.note(f, t + i * 0.085, 0.42, 0.11)); this.note(152, t, 0.30, 0.10, 'sawtooth') }
    if (resumed) return
    if ((pull === 'k' || pull === 'in' || l.part === 'touch') && now.tap > was.tap && t > this.lastTap + 0.05) { this.lastTap = t; if (now.tap - was.tap >= 3) { this.note(1850, t, 0.10, 0.16); this.hiss(t, 0.05, 0.5, 3200, 2) } else this.note(1200, t, 0.05, 0.03) }
    if (pull === 'k' && now.crack > was.crack) { this.hiss(t, 0.22, 1.1, 4200, 0.6); for (let i = 0; i < 14; i++) this.note(2400 + Math.random() * 4600, t + 0.02 + Math.random() ** 2 * 0.7, 0.10 + Math.random() * 0.2, 0.05) }
    if (pull === 'sn' && now.fall > was.fall) for (let i = 0; i < 9; i++) this.note(1700 + Math.random() * 3800, t + 0.5 + Math.random() * 1.6, 0.05, 0.035)
    if (pull && now.pull > was.pull) { for (let i = 0; i < 7; i++) this.note(520 * 1.1225 ** (i * 2), t + i * 0.12, 0.5, 0.022) }
  }
  dispose() {
    if (this.closed) return
    this.closed = true; this.on = false
    this.quiet()
    this.hum?.stop(); this.room?.stop(); this.out?.disconnect()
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
