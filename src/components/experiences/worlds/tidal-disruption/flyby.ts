/** One pass of a star on a parabola, seen from above the same hole, under the same sky. */
import { Debris, ENLARGE, MARKED, parabola, timeTo } from './debris'
import { seen } from './lens'
import { holeRadius } from './orbit'
import { LIMIT, orbitOf, PASS_SUNS, RANGE } from './pass'
import type { Guide, Shot, V3 } from './scene'
import { ease, POINTS } from './tide'
import { placeOf, viewOf, wayAt, type Eye, type View } from './view'

const D = Math.PI / 180, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
/** come: a star flies in and waits at its nearest point. aim: someone moves that point. fly: it passes. rest: the gas has gone its two ways. */
export type Stage = 'come' | 'aim' | 'fly' | 'rest'
/** Units of time for each second, how long the gas is followed, and where the star enters and leaves. */
const RATE = 1.9, LAST = 6.1, FROM = 310, GONE = 520
const HOLE = holeRadius(PASS_SUNS)

export type Places = {
  near: [number, number] | null; far: [number, number] | null
  /** The point nearest to the hole, where the star can be taken, and its size there. */
  grip: [number, number] | null; size: number
  /** A place on the circle for its name. */
  ring: [number, number] | null
  stage: Stage; torn: boolean; held: boolean
  /** Distance to the hole, and the time since the star went through the circle, below zero before. */
  away: number; since: number
}

export class Flyby {
  stage: Stage = 'come'
  /** Closest approach now drawn, and the one it is on its way to. */
  radius: number
  private aim: number
  side?: 'near' | 'far'
  held = false
  eye: Eye = { yaw: -90 * D, pitch: 48 * D, far: 560, fov: 52, at: [.2, 0], roll: 0 }
  /** Where the Milky Way stands behind the hole. */
  sky = { from: 212 * D, tilt: 54 * D }
  view!: View
  private clock = 0
  private quiet = 0
  /** Time from periapsis. */
  private t = 0
  private debris: Debris
  private wide = 1.6
  private slab = false
  private low = false
  private lines = new Float32Array(POINTS * 8)
  private flash = 0

  constructor(radius: number, readonly calm: () => boolean) {
    this.radius = this.aim = radius
    this.debris = new Debris(Math.min(radius, LIMIT - 1))
  }
  get goal() { return this.aim }
  get torn() { return this.radius < LIMIT }
  /** Time since the star crossed the circle, or below zero. */
  private get since() { return this.torn ? this.t + timeTo(this.radius, LIMIT) : -1 }

  /** Fly this pass from the start. */
  go() {
    this.stage = 'fly'; this.clock = 0; this.held = false
    this.radius = this.aim
    this.t = -timeTo(this.radius, FROM)
    if (this.torn) this.debris = new Debris(this.radius)
    if (this.calm()) {
      if (this.torn) { this.t = LAST - timeTo(this.radius, LIMIT); this.stage = 'rest' }
      else { this.stage = 'come'; this.clock = 99 }
    }
  }
  /** Move the nearest point. `glide`: walk there by itself, for whoever would rather watch. */
  move(radius: number, glide = false) {
    this.stage = 'aim'; this.quiet = glide ? -.75 : 0; this.t = 0
    this.aim = clamp(radius, RANGE.min, RANGE.max)
    if (!glide || this.calm()) this.radius = this.aim
  }
  step(delta: number) {
    this.clock += delta
    this.flash *= Math.exp(-delta * 1.7)
    if (this.stage === 'aim') {
      this.radius = mix(this.radius, this.aim, 1 - Math.exp(-delta * 7))
      if (!this.held && (this.quiet += delta) > .34) this.go()
    } else if (this.stage === 'come') {
      const k = 1 - clamp(this.clock / (this.calm() ? .001 : 2.5), 0, 1)
      this.t = -timeTo(this.radius, FROM) * k ** 2.4
    } else if (this.stage === 'fly') {
      const was = this.since
      // Slow near the hole, where everything is decided, and calm at the end.
      const rate = RATE * (this.torn ? mix(1, .72, ease(-.6, .2, was)) * mix(1, .16, ease(LAST - 2.2, LAST, was)) : 1.15)
      this.t += delta * rate
      if (was < 0 && this.since >= 0) this.flash = 1
      if (this.torn && this.since >= LAST) this.stage = 'rest'
      if (!this.torn && parabola(this.radius, this.t).r > GONE) { this.stage = 'come'; this.clock = 0 }
    } else this.t += delta * .012
    const k = 1 - Math.exp(-delta * 2.1)
    this.look(k)
  }

  /** k = 1: at once. */
  look(k: number, turn: [number, number] = this.turned, closer = this.closer) {
    this.turned = turn; this.closer = closer
    const wide = this.torn && this.stage !== 'aim' ? ease(.4, 4.6, this.since) : 0
    const want = this.slab ? { pitch: 52, far: mix(590, 1010, wide), fov: 84, at: [mix(-.16, .1, wide), mix(.04, -.19, wide)] }
      : this.low ? { pitch: 46, far: mix(640, 1080, wide), fov: 56, at: [mix(.22, .34, wide), mix(.2, -.08, wide)] }
      : { pitch: 47, far: mix(560, 960, wide), fov: 52, at: [mix(.17, .24, wide), mix(.06, -.12, wide)] }
    const e = this.eye
    e.pitch = mix(e.pitch, clamp(want.pitch * D + turn[1], 14 * D, 86 * D), k)
    e.yaw = mix(e.yaw, -90 * D + turn[0], k)
    e.far = mix(e.far, want.far * closer, k); e.fov = want.fov
    e.at = [mix(e.at[0], want.at[0], k), mix(e.at[1], want.at[1], k)]
  }
  private turned: [number, number] = [0, 0]
  private closer = 1
  fit(wide: number, slab: boolean, low: boolean) { this.wide = wide; this.slab = slab; this.low = low; this.look(1) }

  /** Which closest approach a place on the picture stands for. */
  radiusAt(at: [number, number]) {
    const d = wayAt(this.view, at), { eye } = this.view
    return d[2] > -.04 ? null : eye[0] - d[0] * eye[2] / d[2]
  }

  /** The picture of this moment. `time`: the clock of everything that boils. */
  shot(time: number, dpr: number, skyTurn: (angle: number, tilt: number) => number[]): { shot: Shot; places: Places } {
    const view = this.view = viewOf(this.eye, [0, 0, 0], this.wide), { eye } = view, { debris } = this
    const apparent = (x: number, y: number) => seen(x, y, eye, HOLE)
    const since = this.stage === 'aim' ? -1 : this.since, broken = since > 0
    if (broken) debris.to(since)
    const c = parabola(this.radius, this.t), at: [number, number] = broken ? [debris.x[0], debris.y[0]] : [c.x, c.y]
    const stretch = broken ? debris.stretch : 1, pull = Math.min(3, (LIMIT / c.r) ** 3)
    // One star fades at the nearest point while the next one is already on its way.
    let there = broken ? 1 - ease(1.6, 3.4, stretch) : 1
    if (this.stage === 'fly' && !this.torn) there *= 1 - ease(GONE - 130, GONE - 10, c.r)
    const long = broken ? 1.3 * Math.min(3.4, stretch) ** .8 : 1 + .3 * Math.min(1, pull) + .22 * Math.max(0, pull - 1)
    // With no star left, the map of the gas is centred on the hole, where the gas turns most sharply.
    const middle: [number, number] = there > 0 ? apparent(...at) : [0, 0]
    const angle = broken ? Math.atan2(debris.y[POINTS + 5] - debris.y[5], debris.x[POINTS + 5] - debris.x[5]) : c.theta
    const cos = Math.cos(-angle), sin = Math.sin(-angle), spin = (v: ArrayLike<number>): V3 => [v[0] * cos - v[1] * sin, v[0] * sin + v[1] * cos, v[2]]
    let reach = 4
    if (broken) reach = this.gas(apparent, middle, cos, sin)
    const field = clamp(reach / .58, 9, 60)
    const from = spin([eye[0] - middle[0], eye[1] - middle[1], eye[2]]).map(v => v / ENLARGE) as V3
    const guides = this.guides(view, apparent, since)
    const mark = (side: 0 | 1): [number, number] | null => {
      if (broken) { const k = side * POINTS + MARKED; return placeOf(view, [...apparent(debris.x[k], debris.y[k]), 0]) }
      const r = c.r + (side ? 1 : -1) * ENLARGE * long * .96
      return placeOf(view, [...apparent(r * Math.cos(c.theta), r * Math.sin(c.theta)), 0])
    }
    const grip = placeOf(view, [this.radius, 0, 0]), edge = placeOf(view, [this.radius + ENLARGE, 0, 0])
    const name = -112 * D
    return {
      shot: {
        eye: spin(eye), from, cam: [0, 3, 6].flatMap(k => spin(view.cam.slice(k, k + 3))), tan: view.tan,
        sky: skyTurn(angle + this.sky.from, this.sky.tilt), hole: HOLE, lines: this.lines, time, dpr, guides, plan: 640,
        values: {
          uWide: field, uAxes: [long, 1 / Math.sqrt(long), 1 / Math.sqrt(long)], uTide: broken ? 1 : Math.min(1, pull), uShear: 0,
          uStar: there, uSpill: ease(.4, 1.3, pull), uRiver: broken ? ease(.02, .3, since) : 0,
          uRing: Math.hypot(...middle) / ENLARGE, uEnds: [0, 0], uGap: 0, uRingWide: 1, uRingLight: 0, uDisc: 0, uDiscIn: 3, uDiscOut: 13, uTurn: time,
        },
      },
      places: {
        near: mark(0), far: mark(1), grip, size: grip && edge ? Math.hypot(edge[0] - grip[0], edge[1] - grip[1]) : 0,
        ring: placeOf(view, [LIMIT * Math.cos(name), LIMIT * Math.sin(name), 0]),
        stage: this.stage, torn: this.torn, held: this.held, away: c.r, since,
      },
    }
  }

  /** Writes the two halves of the gas as the rivers that the shader knows. Returns how far they reach, in radii of the drawn star. */
  private gas(apparent: (x: number, y: number) => [number, number], [ox, oy]: [number, number], cos: number, sin: number) {
    const { debris, lines } = this, first = ENLARGE * .97 / (POINTS - 1)
    let reach = 0
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < POINTS; i++) {
        const k = side * POINTS + i, q = 4 * k, s = i / (POINTS - 1)
        const [ax, ay] = apparent(debris.x[k], debris.y[k]), x = (ax - ox) / ENLARGE, y = (ay - oy) / ENLARGE
        lines[q] = x * cos - y * sin; lines[q + 1] = x * sin + y * cos
        const a = Math.max(0, i - 2), b = Math.min(POINTS - 1, i + 2), base = side * POINTS
        const drawn = Math.hypot(debris.x[base + b] - debris.x[base + a], debris.y[base + b] - debris.y[base + a]) / ((b - a) * first)
        // The same gas on a longer thread is a thinner thread.
        lines[q + 2] = .86 * (1 - s ** 2.6) ** .5 * Math.max(.20, Math.max(1, drawn) ** -.5) + .012
        lines[q + 3] = 1
        reach = Math.max(reach, Math.hypot(x, y))
      }
      for (let pass = 0; pass < 6; pass++) for (let i = 1, q = 4 * (side * POINTS + 1) + 2, p = lines[q - 4]; i < POINTS - 1; i++, q += 4) { const w = lines[q]; lines[q] = (p + 2 * w + lines[q + 4]) / 4; p = w }
    }
    return reach
  }

  /** Thin light on the plane of the orbit: the circle, the path, and where the two marked parcels have been. */
  private guides(view: View, apparent: (x: number, y: number) => [number, number], since: number): Guide[] {
    const out: Guide[] = []
    const trace = (n: number, place: (k: number) => [number, number], width: number, rgb: V3, light: (k: number) => number, speed = 0) => {
      const points: number[] = [], lights: number[] = []
      const flush = () => { if (lights.length > 1) out.push({ points: points.slice(), lights: lights.slice(), rgb, width, speed }); points.length = lights.length = 0 }
      for (let i = 0; i <= n; i++) {
        const p = placeOf(view, [...apparent(...place(i / n)), 0])
        if (!p || Math.abs(p[0]) > 2.4 || Math.abs(p[1]) > 2.4) { flush(); continue }
        points.push(...p); lights.push(light(i / n))
      }
      flush()
    }
    const cross = this.torn ? -Math.acos(clamp(2 * this.radius / LIMIT - 1, -1, 1)) : 0
    const inside = this.torn && this.stage === 'aim' ? 1 : 0
    // The circle. It lights up where the star went through it.
    trace(180, k => [LIMIT * Math.cos(k * 2 * Math.PI), LIMIT * Math.sin(k * 2 * Math.PI)], 1.25, [1, .60, .30],
      k => { const a = k * 2 * Math.PI, d = Math.abs(((a - cross + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); return .34 + .3 * inside + 3.4 * this.flash * Math.exp(-((d / .42) ** 2)) })
    const path = orbitOf(this.radius), on = (theta: number, offset = 0): [number, number] => { const r = path.distance(theta, offset); return [r * Math.cos(theta), r * Math.sin(theta)] }
    const fade = (theta: number) => 1 - ease(1.5, 2.45, Math.abs(theta))
    // Past the circle there is no star to follow this line, so it only stays as a hint.
    const after = this.torn && since > 0 ? .3 : 1
    trace(150, k => on(mix(-2.45, 2.45, k)), 1, [1, .86, .66], k => { const a = mix(-2.45, 2.45, k); return .42 * fade(a) * (a > cross && this.torn ? after : 1) }, 1)
    if (since > 0) for (const side of [0, 1] as const) {
      const offset = Debris.offset(side, MARKED), end = this.debris.swept[side], chosen = !this.side || (this.side === 'near') === (side === 0)
      trace(110, k => on(mix(path.release, end, k), offset), chosen ? 1.5 : 1, side ? [.74, .86, 1] : [1, .52, .20], k => (chosen ? .62 : .16) * ease(0, .1, k))
    }
    return out
  }
}
