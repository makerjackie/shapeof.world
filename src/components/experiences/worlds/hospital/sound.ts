import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { LAB } from './lab/path'
import { beatNumber } from './monitor'

export type HospitalMix = {
  zone: 'hospital' | 'lab' | 'ct' | 'volume' | 'ward'
  progress?: number
  moving?: boolean
  /** Sound source on screen, -1 at the left edge, +1 at the right. */
  pan?: number
}

const TAU = Math.PI * 2
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Short, original Foley. Frequencies are resonances of stylized objects.
 * For hiss the frequency is the noise bandwidth. No recordings or alarms. */
type Part = [kind: 'ring' | 'hiss', delay: number, duration: number, attack: number, gain: number, from: number, to: number]

const effects = {
  pulse: [
    ['ring', 0, .091, .009, .038, 793, 793],
    ['ring', 0, .058, .008, .009, 1586, 1586],
  ],
  lift: [
    ['ring', 0, 0.74, 0.008, 0.078, 904, 902],
    ['ring', 0, 0.34, 0.004, 0.025, 2176, 2170],
    ['hiss', 0.12, 0.78, 0.23, 0.033, 420, 2150],
  ],
  vehicle: [
    ['hiss', 0, 1.64, 0.71, 0.06, 920, 250],
    ['ring', 0, 1.54, 0.6, 0.027, 132, 75],
    ['hiss', 0.45, 0.94, 0.24, 0.032, 1960, 670],
  ],
  report: [
    ['hiss', 0, 0.14, 0.03, 0.038, 2440, 1100],
    ['ring', 0.018, 0.56, 0.022, 0.081, 759, 764],
    ['ring', 0.018, 0.28, 0.019, 0.028, 1925, 1920],
  ],
  arrival: [
    ['hiss', 0, 0.21, 0.051, 0.078, 600, 1820],
    ['ring', 0.055, 0.122, 0.003, 0.139, 235, 125],
    ['hiss', 0.089, 0.074, 0.001, 0.076, 3650, 890],
  ],
  door: [
    ['hiss', 0, 0.72, 0.22, 0.044, 570, 1900],
    ['hiss', 0.55, 0.091, 0.001, 0.067, 1670, 520],
    ['ring', 0.547, 0.091, 0.003, 0.085, 158, 89],
  ],
  click: [
    ['hiss', 0, 0.049, 0.001, 0.065, 3470, 1250],
    ['ring', 0, 0.042, 0.002, 0.087, 620, 270],
  ],
  barcode: [
    ['hiss', 0, 0.033, 0.001, 0.04, 3340, 1120],
    ['ring', 0.011, 0.086, 0.007, 0.065, 1594, 1638],
  ],
  slice: [
    ['hiss', 0, 0.056, 0.005, 0.051, 4630, 1730],
    ['ring', 0, 0.043, 0.002, 0.043, 490, 205],
  ],
  switch: [
    ['hiss', 0, 0.047, 0.001, 0.072, 2870, 1420],
    ['ring', 0, 0.088, 0.001, 0.108, 330, 205],
    ['hiss', 0.048, 0.041, 0.001, 0.056, 3600, 1490],
  ],
} satisfies Record<string, Part[]>

export type HospitalCue = keyof typeof effects

function makeEffect(context: AudioContext, cue: HospitalCue) {
  const parts = effects[cue]
  const seconds = Math.max(...parts.map(p => p[1] + p[2]))
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * seconds) + 1, rate)
  const samples = buffer.getChannelData(0)
  for (const [kind, delay, duration, attack, level, from, to] of parts) {
    let phase = 0, lp = 0, dc = 0
    const start = Math.round(delay * rate)
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate, frequency = from + (to - from) * (t / duration)
      const ratio = Math.max(0, (t - attack) / (duration - attack))
      const envelope = t < attack ? (t / attack) ** 2 : (1 - ratio) ** (duration > 0.6 && kind === 'hiss' ? 1.7 : 3)
      let sample: number
      if (kind === 'hiss') {
        const k = TAU * frequency / rate
        lp += (Math.random() * 2 - 1 - lp) * k
        dc += (lp - dc) * (k * 0.12)
        sample = (lp - dc) / Math.sqrt(k)
      } else {
        phase += TAU * frequency / rate
        sample = Math.sin(phase)
      }
      samples[start + i] += sample * level * envelope
    }
  }
  return buffer
}

/** A quiet stereo ventilation bed, a narrow motor resonance and its mechanical air noise.
 * All layers are live nodes, so a user dragging backwards never reverses a recording. */
function buildMix(context: AudioContext) {
  const bus = context.createGain()
  bus.gain.value = 0
  bus.connect(context.destination)
  bus.gain.setTargetAtTime(0.84, context.currentTime, 0.035)

  const noise = context.createBuffer(2, Math.floor(context.sampleRate * 2.7), context.sampleRate)
  for (let c = 0; c < 2; c++) {
    const channel = noise.getChannelData(c)
    for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
  }
  const air = context.createBufferSource()
  air.buffer = noise
  air.loop = true
  const floor = context.createBiquadFilter()
  floor.type = 'highpass'
  floor.frequency.value = 94
  const vent = context.createBiquadFilter()
  vent.type = 'lowpass'
  vent.frequency.value = 614
  const room = context.createGain()
  room.gain.value = 0.078
  air.connect(floor).connect(vent).connect(room).connect(bus)

  const rotor = context.createOscillator()
  rotor.frequency.value = 102
  const hum = context.createGain()
  hum.gain.value = 0.003
  const bearing = context.createBiquadFilter()
  bearing.type = 'bandpass'
  bearing.frequency.value = 320
  bearing.Q.value = 2.4
  const motor = context.createGain()
  motor.gain.value = 0
  const pan = context.createStereoPanner()
  rotor.connect(hum).connect(pan).connect(bus)
  floor.connect(bearing).connect(motor).connect(pan)

  // A single short, muffled reflection off the opposite wall.
  const echo = context.createDelay(0.12)
  echo.delayTime.value = 0.046
  const wet = context.createGain()
  wet.gain.value = 0.115
  const wall = context.createBiquadFilter()
  wall.type = 'lowpass'
  wall.frequency.value = 2400
  echo.connect(wall).connect(wet).connect(bus)
  air.start()
  rotor.start()
  return { context, bus, echo, vent, room, pan, motor, bearing, rotor, hum }
}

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
  private mix: ReturnType<typeof buildMix> | null = null
  private clips = new Map<HospitalCue, AudioBuffer>()
  private last = new Map<HospitalCue, number>()
  private active = new Set<AudioBufferSourceNode>()
  private previous: HospitalMix['zone'] | null = null
  private progress = 0
  private lastTime = -1
  private lastMix = -1

  /** Only called synchronously from a trusted gesture or the explicit sound button. */
  unlock(confirm = false) {
    if (blocked() || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.mix) {
      let context: AudioContext | undefined
      try {
        context = new window.AudioContext({ latencyHint: 'interactive' })
        this.mix = buildMix(context)
      } catch {
        void context?.close().catch(() => {})
        return
      }
    }
    const mix = this.mix
    if (!confirm && mix.context.state === 'running') return
    void mix.context.resume().then(() => {
      if (confirm && mix === this.mix) this.cue('switch')
    }).catch(() => {})
  }

  interrupt() {
    this.previous = null
    this.lastMix = -1
    for (const source of this.active) source.stop()
    this.active.clear()
  }

  visibility() {
    const mix = this.mix
    if (!mix) return
    if (blocked()) {
      this.interrupt()
      void mix.context.suspend().catch(() => {})
    } else {
      void mix.context.resume().catch(() => {})
    }
  }

  close() {
    const mix = this.mix
    this.interrupt()
    this.mix = null
    this.clips.clear()
    this.last.clear()
    if (mix) void mix.context.close().catch(() => {})
  }

  cue(name: HospitalCue, position = 0) {
    if (name === 'door' || name === 'switch') haptic(name === 'door' ? 'tap' : 'tick')
    const mix = this.mix
    if (!mix || blocked() || mix.context.state !== 'running' || this.active.size >= 7) return
    const context = mix.context
    const now = context.currentTime
    const spacing = name === 'report' || name === 'vehicle' ? 0.66 : name === 'slice' ? 0.054 : 0.085
    if (now - (this.last.get(name) ?? -1) < spacing) return
    this.last.set(name, now)
    let clip = this.clips.get(name)
    if (!clip) {
      clip = makeEffect(context, name)
      this.clips.set(name, clip)
    }
    const source = context.createBufferSource()
    source.buffer = clip
    const pan = context.createStereoPanner()
    const side = clamp(position, -1, 1) * 0.8
    if (name === 'vehicle') {
      pan.pan.setValueAtTime(clamp(side - 0.6, -1, 1), now)
      pan.pan.linearRampToValueAtTime(clamp(side + 0.6, -1, 1), now + clip.duration)
    } else {
      pan.pan.value = side
    }
    if (name === 'slice' || name === 'click') source.playbackRate.value = 0.96 + Math.random() * 0.08
    source.connect(pan).connect(mix.bus)
    pan.connect(mix.echo)
    this.active.add(source)
    source.onended = () => {
      source.disconnect()
      pan.disconnect()
      this.active.delete(source)
    }
    source.start()
  }

  /** t is the same clock in seconds used by the scanner. The carousel makes a turn in 4 s. */
  update(t: number, { zone, progress = 0, moving = true, pan = 0 }: HospitalMix) {
    const mix = this.mix
    if (!mix || blocked() || mix.context.state !== 'running') return
    const p = clamp(progress, 0, 1)
    const delta = p - this.progress
    const continuous = zone === this.previous && t >= this.lastTime && t - this.lastTime < 0.45
    if (continuous) {
      if (zone === 'ward' && moving && beatNumber(t) > beatNumber(this.lastTime)) {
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

    const now = mix.context.currentTime
    if (continuous && now - this.lastMix < 1 / 30) return
    this.lastMix = now
    const ct = zone === 'ct' && moving
    const line = zone === 'lab' && moving && p < LAB.parked
    const driving = line && (p < LAB.reader || (p > LAB.depart && p < LAB.dock) || p > LAB.transfer)
    const cycle = ct ? Math.sin(t * Math.PI / 2) : 0
    const roomLevel = zone === 'volume' ? 0.023 : zone === 'hospital' ? 0.088 : 0.068
    const follow = (param: AudioParam, value: number, tau = 0.065) => param.setTargetAtTime(value, now, tau)
    follow(mix.room.gain, roomLevel, 0.2)
    follow(mix.vent.frequency, zone === 'hospital' ? 684 : 494, 0.25)
    follow(mix.pan.pan, clamp(pan * 0.58 - cycle * 0.24, -1, 1))
    follow(mix.hum.gain, ct ? 0.017 + 0.002 * cycle : line ? 0.009 : zone === 'volume' ? 0 : 0.003)
    follow(mix.rotor.frequency, ct ? 127 - 2 * cycle : driving ? 187 : line ? 149 : 102)
    follow(mix.bearing.frequency, ct ? 598 + cycle * 174 : driving ? 1160 : 445)
    follow(mix.motor.gain, ct ? 0.152 + 0.039 * cycle : driving ? 0.098 : line ? 0.065 : 0)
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
