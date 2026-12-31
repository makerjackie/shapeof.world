import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { useEffect, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { beatNumber } from './monitor'
import { LAB } from './lab/path'

export type HospitalMix = {
  zone: 'hospital' | 'lab' | 'ct' | 'volume' | 'ward'
  progress?: number
  moving?: boolean
  monitor?: boolean
  /** Sound source on screen, -1 at the left edge, +1 at the right. */
  pan?: number
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// The little monitor marker is locked to the ECG, not to a recorded rhythm.
// Use the original 793 Hz fundamental and second harmonic without pitch jitter.
function pulse(c: AudioContext) {
  const b = c.createBuffer(1, Math.round(c.sampleRate * .091), c.sampleRate)
  const a = b.getChannelData(0)
  for (let i = 0; i < a.length; i++) {
    const t = i / c.sampleRate
    const phase = 2 * Math.PI * t * 793
    const env = Math.min(1, t / .009, (a.length - 1 - i) / (.028 * c.sampleRate))
    a[i] = env * (.234 * Math.sin(phase) + .056 * Math.sin(2 * phase))
  }
  return b
}
const contacts = {
  pulse: 'pulse', lift: 'lift', arrival: 'door', door: 'door', report: 'report',
  click: 'switch', barcode: 'barcode', slice: 'switch', switch: 'switch',
} as const
export type HospitalCue = keyof typeof contacts

const milestones: [number, HospitalCue, number][] = [
  [LAB.reader, 'click', -0.45],
  [LAB.read, 'barcode', -0.45],
  [LAB.dock, 'arrival', 0],
  [LAB.transfer, 'switch', 0.16],
  [LAB.parked, 'click', 0.38],
  [LAB.checked, 'report', 0.56],
]

function blocked() {
  return typeof document === 'undefined' || document.hidden || isWorldAudioMuted() || isWorldPaused()
}

export class HospitalSound {
  private bank = new SoundBank({ ...recordings, pulse }, {}, 5)
  private last = new Map<HospitalCue, number>()
  private previous: HospitalMix['zone'] | null = null
  private progress = 0
  private lastTime = -1

  unlock(confirm = false) {
    this.bank.open()
    if (confirm) this.cue('switch')
  }

  interrupt() {
    this.previous = null
    this.bank.stop()
  }

  visibility() {
    if (blocked()) this.interrupt()
  }

  close() {
    this.interrupt()
    this.last.clear()
    this.bank.close()
  }

  cue(name: HospitalCue, position = 0) {
    const now = performance.now()
    const spacing = name === 'report' ? 660 : name === 'slice' ? 54 : 85
    if (now - (this.last.get(name) ?? -Infinity) < spacing) return
    this.last.set(name, now)
    if (name === 'door' || name === 'switch') haptic(name === 'door' ? 'tap' : 'tick')
    else if (name !== 'pulse' && name !== 'slice') haptic(name === 'arrival' ? 'tap' : 'tick', .52)
    // Compensate for the correlated channels when panning a close contact.
    const level = name === 'slice' ? .56 : name === 'pulse' || name === 'lift' ? .79 :
      name === 'door' || name === 'arrival' || name === 'barcode' ? .74 : .92
    this.bank.play(contacts[name], level, name === 'slice' ? 1.2 : 1, 0, 'action',
      { pan: clamp(position, -1, 1) * .8, hz: 16800 })
  }

  update(t: number, { zone, progress = 0, moving = true, monitor = false, pan = 0 }: HospitalMix) {
    if (blocked()) return
    const p = clamp(progress, 0, 1)
    const delta = p - this.progress
    const continuous = zone === this.previous && t >= this.lastTime && t - this.lastTime < 0.45
    if (continuous) {
      if (zone === 'ward' && monitor && moving && beatNumber(t) > beatNumber(this.lastTime)) {
        this.cue('pulse', pan)
      } else if (zone === 'lab' && delta > 0 && delta < 0.13) {
        for (const [at, cue, side] of milestones) {
          if (this.progress < at && p >= at) this.cue(cue, pan * 0.6 + side * 0.4)
        }
      } else if (zone === 'volume' && Math.floor(32 * this.progress) !== Math.floor(32 * p)) {
        this.cue('slice', pan)
      } else if (zone === 'ct' && this.progress < 0.985 && p >= 0.985 && delta < 0.18) {
        this.cue('switch', pan)
      }
    }
    this.progress = p
    this.previous = zone
    this.lastTime = t

    const ct = zone === 'ct' && moving
    const line = zone === 'lab' && moving && p < LAB.parked
    const driving = line && (p < LAB.reader || (p > LAB.depart && p < LAB.dock) || p > LAB.transfer)
    const motor = ct ? 1 : driving ? .88 : line ? .66 : 0
    this.bank.bed('hall', [zone === 'hospital' ? 1 : .85, motor], 1, 1600 + motor * 3300, clamp(pan * .58, -1, 1))
  }
}

/** The kit speaker button shares the global mute preference. No sound starts on mount. */
export function useHospitalSound() {
  const { muted, toggleMuted } = useSiteBgm()
  const [audio] = useState(() => new HospitalSound())
  useEffect(() => {
    if (muted) {
      audio.close()
      return
    }
    const start = (event: Event) => {
      if (!event.isTrusted) return
      if (event.target instanceof Element && event.target.closest('.wk-tools [aria-pressed]')) return
      audio.unlock()
    }
    const visible = () => audio.visibility()
    const unsubscribe = subscribeWorldPlayback({ onPause: visible, onResume: visible })
    window.addEventListener('pointerdown', start, true)
    window.addEventListener('pointerup', start, true)
    window.addEventListener('keydown', start, true)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('pointerup', start, true)
      window.removeEventListener('keydown', start, true)
      document.removeEventListener('visibilitychange', visible)
      unsubscribe()
      audio.close()
    }
  }, [audio, muted])
  const toggle = () => {
    if (toggleMuted()) audio.close()
    else audio.unlock(true)
  }
  return { audio, sound: !muted, toggle }
}
