import { haptic } from '~/lib/app-bridge'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { clamp } from './model'
import { circle, cutterRate, part, pushTime, travelTime, finaleTime, reachBowl } from './drive'

export const VIEWS = ['street', 'bite', 'balance', 'haul', 'push', 'line', 'through'] as const
export type StepId = (typeof VIEWS)[number]
export const snap = (speed: number) => (Math.abs(speed) < 0.055 ? 0 : Math.round(clamp(speed) * 100) / 100)
export type Cue = 'bowl' | 'land' | 'latch' | 'gravel' | 'fracture' | 'train'
export const stops = {
  haul: [0, 3.94, 8.01, travelTime],
  through: [0, 2.34, 4.33, 7.24, 10.482, 15.72, 16.67, finaleTime],
}
export const duration = { street: 1, bite: 1, balance: 1, haul: travelTime, push: 1, line: 7, through: finaleTime }

export function arrival(params: Record<string, string>) {
  const step = readOption(params, 'step', VIEWS, 'street')
  const speed = step === 'balance' || step === 'street' ? snap(readNumber(params, 'speed', 0, { min: -1, max: 1 })) : 0
  const angle = readNumber(params, 'angle', 0.117, { min: -circle, max: circle })
  const time = readNumber(params, 'at', 0, { min: 0, max: duration[step] })
  const steer = readNumber(params, 'steer', 0, { min: -1, max: 1 })
  const tried = !!speed || readBoolean(params, 'tried', false)
  return { step, speed, angle, time, steer, tried }
}
export type Place = ReturnType<typeof arrival>
export type Reading = Place & { playing: boolean; dragging: boolean; shown: boolean }
export function pack({ step, time, speed, angle, steer, tried }: Place): ShareState {
  return {
    step,
    ...(time > 0 ? { at: time } : {}),
    ...(speed ? { speed } : {}),
    ...(step === 'bite' || step === 'push' ? { angle: angle % circle } : {}),
    ...(step === 'push' ? { steer } : {}),
    ...(tried ? { tried: 1 } : {}),
  }
}

/** State evolves on the renderer clock, including during autoplay. No independent
 * timers to catch up, no continuing a stroke after a chapter change. */
export class Journey {
  step: StepId
  speed: number
  angle: number
  time: number
  steer: number
  tried: boolean
  calm: boolean
  playing = false
  dragging = false
  pull: number | null = null
  held = false
  retract = 0
  pickup = 1
  omega = 0
  private requested = 0
  private elapsed = 0
  private snapStart = 0
  private destination = 0
  private snapLength = 0
  private base = 0
  private lastGrain = 0
  private restored = false
  private sound: (name: Cue, pitch?: number) => void
  constructor(place: Place, calm: boolean, sound: (name: Cue, pitch?: number) => void = () => {}) {
    this.step = place.step
    this.speed = place.speed
    this.lastGrain = this.angle = place.angle
    // A link can land in the middle of the zoom or pressure grouting.
    // Keep that instant still until the first gesture.
    this.restored =
      (place.step === 'bite' && place.tried) || (place.step === 'line' && place.time >= 6 && place.time < 7)
    this.time = place.time
    this.steer = place.steer
    this.retract = place.step === 'push' && place.time === 1 ? 1 : 0
    this.tried = place.tried
    this.calm = calm
    this.sound = sound
  }
  get shown() {
    if (this.step === 'line' || this.step === 'push' || this.step === 'haul' || this.step === 'through')
      return this.playing || this.time >= duration[this.step]
    return this.tried
  }
  read(): Reading {
    const { step, speed, angle, time, steer, tried, dragging, playing, shown } = this
    return { step, speed, angle, time, steer, tried, dragging, playing, shown }
  }
  enter(step: StepId) {
    const returning = (step === 'street' && this.step === 'balance') || (step === 'balance' && this.step === 'street')
    if (!returning) this.speed = 0
    this.restored = this.playing = this.held = this.dragging = false
    this.step = step
    this.pull = null
    this.omega = this.requested = 0
    this.tried = this.speed !== 0
    this.elapsed = this.snapLength = this.time = 0
    this.pickup = 1
    this.steer = 0
    this.retract = 0
    this.angle %= circle
    this.lastGrain = this.angle
  }
  setReduced(calm: boolean) {
    this.calm = calm
    if (calm) {
      this.omega = this.requested = 0
      this.pickup = 1
      this.playing = this.held = false
      if (this.snapLength) this.time = this.destination
      this.snapLength = 0
      if (this.step === 'bite' && this.time > 0) this.time = 1
    }
  }
  balance(value: number) {
    this.playing = false
    this.tried = true
    const next = snap(value)
    if (this.speed !== 0 && this.speed * next <= 0) haptic('tick', 0.63)
    this.speed = next
  }
  spin(delta: number) {
    this.restored = this.playing = false
    this.tried = true
    if (this.calm) {
      this.angle += delta
      this.time = 1
    } else {
      this.angle += delta * 0.128
      this.requested = clamp(this.requested + delta * 0.472, -0.71, 0.71)
      this.omega = clamp(this.omega + delta * 0.451, -0.576, 0.576)
    }
  }
  press(active: boolean) {
    this.playing = false
    this.held = active
    if (active) {
      if (this.time >= 1) {
        this.time = this.steer = this.retract = 0
      }
      this.tried = true
      if (this.calm) this.time = Math.min(1, this.time + 0.25)
    }
  }
  get grouting() {
    return this.step === 'line' && this.time >= 6 && this.time < 7
  }
  get blocked() {
    return !!this.snapLength || this.time >= 6
  }
  get raising() {
    return !!this.snapLength || this.pickup < 1
  }
  release(tapped = false) {
    this.dragging = false
    if (!tapped && this.step === 'bite') this.requested = 0
  }
  dragPiece(u: number) {
    if (this.blocked) return
    this.pickup = 1
    this.time = Math.floor(this.time) + clamp(u, 0, 0.804)
    if (u >= 0.804) this.place(true)
  }
  place(fit: boolean) {
    if (this.blocked) return
    this.pickup = 1
    const before = Math.floor(this.time)
    this.dragging = false
    this.snapStart = this.time
    this.destination = before + (fit ? 1 : 0)
    this.snapLength = fit ? 0.147 + (this.destination - this.time) * 0.475 : 0.235
    this.elapsed = 0
    if (this.calm) {
      this.snapLength = 0
      this.time = this.destination
      if (fit) this.seated(this.time)
    }
  }
  private seated(count: number) {
    if (count < 6 && !this.calm) this.pickup = 0
    haptic('tap', count === 6 ? 1 : 0.68)
    if (!this.calm || count !== 6) this.sound('land', 0.824 + 0.064 * (count % 3))
    if (count === 6) this.sound('latch')
  }
  private grains() {
    if (Math.abs(this.angle - this.lastGrain) > 0.451) {
      this.lastGrain = this.angle
      this.sound('gravel', 0.72 + Math.sin(this.angle * 44) * 0.114)
    }
  }
  jump(value: number) {
    this.restored = this.playing = this.held = false
    this.tried = true
    this.snapLength = 0
    this.pickup = 1
    this.time = clamp(value, 0, duration[this.step])
  }
  play() {
    this.restored = false
    const s = this.step
    this.elapsed = 0
    this.tried = true
    this.dragging = this.held = false
    this.snapLength = 0
    this.pickup = 1
    if (s === 'haul' || s === 'through') {
      if (this.calm) {
        const next = stops[s].find((t) => t > this.time + 0.01)
        this.jump(next ?? 0)
        return
      }
      if (this.time >= duration[s]) this.time = 0
      if (s === 'through' && this.time < 0.01) this.sound('fracture')
    }
    if (s === 'line' && this.time >= 7) this.time = 0
    if (s === 'push') {
      if (this.time >= 1) this.time = this.retract = 0
      // Only the guided example steers on its own. Continuing a hand-driven
      // stroke keeps the direction the viewer chose.
      if (!this.time) this.steer = 0.87
    }
    if (this.calm) {
      if (s === 'balance') this.speed = 0.83
      if (s === 'bite') {
        this.time = 1
        this.angle -= 0.527
        this.sound('gravel')
      }
      if (s === 'line') {
        if (this.time < 6) this.place(true)
        else this.time = this.time < 6.5 ? 6.556 : 7
      }
      if (s === 'push') this.time = Math.min(1, this.time + 0.25)
      return
    }
    if (s === 'bite') this.requested = this.omega = 0
    this.playing = true
    this.base = this.time
  }
  /** A soft speed limit resists flicking. Unspent motion carries the rotor
   * through release, then viscous drag brings it to rest. */
  tick(dt: number) {
    if (this.restored) return
    const before = this.time,
      s = this.step
    if (this.playing || this.snapLength) this.elapsed += dt
    if (s === 'balance' && this.playing) {
      const u = Math.min(1, this.elapsed / 5.1)
      this.speed = snap(Math.sin(circle * u))
      if (u === 1) this.playing = false
    }
    if (s === 'bite') {
      if (!this.calm && this.tried) this.time = Math.min(1, this.time + dt / 1.05)
      if (this.playing) {
        this.omega = -0.394 * part(this.elapsed, 0, 0.72) * (1 - part(this.elapsed, 3.086, 4.61))
        if (this.elapsed >= 4.61) this.playing = false
      } else if (Math.abs(this.requested) > 0.0004 || Math.abs(this.omega) > 0.0014) {
        const goal = clamp(this.requested * 4.6, -0.68, 0.68)
        this.omega += (goal - this.omega) * (1 - Math.exp(-dt * (this.dragging ? 8.3 : 3.06)))
        this.requested *= Math.exp(-dt * 3.36)
      } else this.omega = this.requested = 0
      this.angle += this.omega * dt
      this.grains()
    }
    if (s === 'push' && (this.playing || this.held) && !this.calm) {
      this.time = Math.min(1, before + dt / pushTime)
      // Compress only the thrust stroke. At 300× the teeth would strobe.
      this.angle -= (this.time - before) * pushTime * cutterRate
      if (this.time === 1) {
        this.held = this.playing = false
        this.sound('land', 0.713)
      }
    }
    if (s === 'push') {
      this.retract = this.time < 1 ? 0 : this.calm ? 1 : Math.min(1, this.retract + dt / 0.824)
    }
    if (s === 'line') {
      if (this.pickup < 1) this.pickup = Math.min(1, this.pickup + dt / 0.489)
      if (this.snapLength) {
        const a = part(this.elapsed, 0, this.snapLength)
        this.time = this.snapStart + (this.destination - this.snapStart) * a
        if (a === 1) {
          this.time = this.destination
          if (this.destination > this.snapStart) this.seated(this.time)
          this.snapLength = 0
        }
      } else if (this.playing && before < 6) {
        const u = Math.min(6, this.base + this.elapsed / 1.534)
        this.time = Math.floor(u) + part(u % 1, u < 1 ? 0.065 : 0.337, 1)
        if (Math.floor(before) < Math.floor(this.time)) this.seated(Math.floor(this.time))
      } else if (before >= 6 && before < 7 && !this.calm) {
        this.time = Math.min(7, this.time + dt / 3.053)
      }
      if (this.time === 7) this.playing = false
    }
    if ((s === 'haul' || s === 'through') && this.playing) {
      this.time = Math.min(duration[s], before + dt)
      if (s === 'haul') {
        if (before < 6.634 && this.time >= 6.634) this.sound('gravel', 1.03)
        if (before < 10.597 && this.time >= 10.597) this.sound('gravel', 0.873)
      }
      if (s === 'through') {
        if (before < 1.42 && this.time >= 1.42) {
          haptic('thud', 0.91)
          this.sound('land', 0.634)
        }
        if (this.time > 10.32 && this.time < 11.96) {
          const pass = part(this.time, 10.32, 10.72) * (1 - part(this.time, 10.86, 11.96))
          haptic('rumble', 0.81 * pass)
        }
        if (before < 6.42 && this.time >= 6.42) this.sound('train')
        if (before < reachBowl - 0.111 && this.time >= reachBowl - 0.111) this.sound('bowl', 0.93)
      }
      if (this.time >= duration[s]) this.playing = false
    }
    if (!this.calm) {
      if (s === 'balance' || s === 'street' || (s === 'bite' && !this.tried)) this.angle -= cutterRate * dt
    }
  }
  get moving() {
    if (this.calm || this.restored) return false
    const s = this.step
    return (
      this.playing ||
      this.held ||
      this.raising ||
      (s === 'push' && this.time === 1 && this.retract < 1) ||
      s === 'street' ||
      s === 'balance' ||
      (s === 'bite' && (!this.tried || this.time < 1 || !!this.omega || !!this.requested)) ||
      this.grouting
    )
  }
}
