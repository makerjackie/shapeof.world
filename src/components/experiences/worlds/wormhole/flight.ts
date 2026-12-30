import { add, cross, GROUND, mix, mul, sub, unit, type V } from './geometry'
import { between, MOUTH, radius, startOfArc } from './model'
import { clamp, lerp } from './projection'

export const GRAVITY = 9.80665
export const BALL = .148
export const FROST = .14
export type Point = { p: V; l: number }
export type State = Point & { speed: V; radial: number; angle: number }

export function fromLocal([x, y, z]: V, yaw: number): V {
  return [x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)]
}

export const station = (p: V) => startOfArc(Math.hypot(...p), MOUTH)
export const dot = (a: V, b: V) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
function slope(l: number) {
  const k = 2 / Math.PI
  return Math.sign(l) * k * Math.atan(k * Math.max(0, Math.abs(l) - MOUTH.a) / MOUTH.M)
}

// In an ultrastatic metric the spatial path of a freely coasting massive
// body is a geodesic of the spatial metric. Parametrise by arc length s,
// not coordinate time along a light ray. The speed ds/dt is set by the hand.
type Orbit = { l: number; radial: number; angle: number }
export function advance(q: Orbit, b: number, h: number): Orbit {
  const acceleration = (l: number) => b * b * slope(l) / radius(l) ** 3
  const spin = (l: number) => b / radius(l) ** 2
  const a1 = acceleration(q.l), d1 = q.radial
  const x2 = q.l + h * d1 / 2, a2 = acceleration(x2), d2 = d1 + h * a1 / 2
  const x3 = q.l + h * d2 / 2, a3 = acceleration(x3), d3 = d1 + h * a2 / 2
  const x4 = q.l + h * d3, a4 = acceleration(x4), d4 = d1 + h * a3
  return {
    l: q.l + h * (d1 + 2*d2 + 2*d3 + d4) / 6,
    radial: q.radial + h * (a1 + 2*a2 + 2*a3 + a4) / 6,
    angle: q.angle + h * (spin(q.l) + 2*spin(x2) + 2*spin(x3) + spin(x4)) / 6,
  }
}

/** Globe directions share a chart. Only the snow panorama reverses z.
 * Launch from one side, coast to the specified station on the other. */
export class Flight {
  readonly impact: number
  readonly duration: number
  readonly exit: State
  readonly crossing: number
  private readonly samples: Orbit[] = []
  private readonly ds = .0025
  private readonly axis: V
  private readonly tangent: V

  constructor(from: V, towards: V, end: number, readonly velocity: number, far = Math.abs(end)) {
    const sign = Math.sign(end)
    const l = -sign * station(from)
    this.axis = unit(from)
    const normal = cross(this.axis, unit(towards))
    this.tangent = unit(cross(normal, this.axis))
    const target = Math.atan2(Math.hypot(...normal), dot(this.axis, unit(towards)))
    const b = this.impact = between(l, far * sign, target).impact
    let q: Orbit = { l, radial: sign * Math.sqrt(1 - (b / radius(l)) ** 2), angle: 0 }
    let crossing = 0
    this.samples.push(q)
    // An axial throw has Δℓ = Δs. Oblique paths take a longer route.
    for (let i = 0; sign * (end - q.l) > 0 && i < 8000; i++) {
      const previous = q
      q = advance(q, b, this.ds)
      this.samples.push(q)
      if (previous.l * sign < 0 && q.l * sign >= 0) crossing = i - previous.l / (q.l - previous.l)
    }
    const k = this.samples.length - 2, penultimate = this.samples[k]
    this.duration = (k + (end - penultimate.l) / (q.l - penultimate.l)) * this.ds / velocity
    this.crossing = crossing * this.ds / velocity
    this.exit = this.at(this.duration)
  }

  at(t: number): State {
    const u = clamp(t, 0, this.duration) * this.velocity / this.ds
    const i = Math.min(Math.floor(u), this.samples.length - 2), f = u - i
    const a = this.samples[i], b = this.samples[i+1]
    const l = lerp(a.l, b.l, f), angle = lerp(a.angle, b.angle, f)
    const radial = lerp(a.radial, b.radial, f), r = radius(l)
    const c = Math.cos(angle), s = Math.sin(angle)
    const er = add(mul(this.axis, c), mul(this.tangent, s))
    const ep = add(mul(this.axis, -s), mul(this.tangent, c))
    const speed = mul(add(mul(er, slope(l)*radial), mul(ep, this.impact / r)), this.velocity)
    return { p: mul(er, r), l, speed, radial, angle }
  }
}

type Hop = { t: number; p: V; v: V; impact: number; end: number; mark: V }
function fall(start: V, speed: V, t: number): V {
  const p = add(start, mul(speed, t))
  p[1] -= .5 * GRAVITY * t * t
  return p
}

/** Outside the mouth, restore local gravity. The two coefficients are
 * illustrative. Each hit dissipates energy and presses the ball into snow. */
export class Landing {
  readonly hops: Hop[] = []
  readonly rest: V
  readonly settled: number

  constructor(exit: State) {
    let p = exit.p, v = exit.speed, t = 0
    for (const elasticity of [.51, .488, 0]) {
      const height = Math.max(0, p[1] - (GROUND + BALL))
      const impact = Math.sqrt(v[1] ** 2 + 2 * GRAVITY * height)
      const dt = (v[1] + impact) / GRAVITY
      const mark = fall(p, v, dt)
      this.hops.push({ t, p, v, end: t + dt, impact, mark })
      t += dt
      p = mark
      v = [v[0] * .418, impact * elasticity, v[2] * .418]
    }
    this.rest = add(p, [v[0] * .19, -.024, v[2] * .19])
    this.settled = t + .36
  }

  at(t: number) {
    const active = this.hops.find(h => h.end > t), last = this.hops[2]
    const p = active ? fall(active.p, active.v, t - active.t)
      : mix(last.mark, this.rest, 1 - (1 - clamp((t - last.end) / .36)) ** 2)
    let compression = 0
    for (const h of this.hops) compression += .22 * h.impact / 5 * Math.exp(-(((t - h.end) * 32) ** 2))
    p[1] -= BALL * compression
    return { p, l: station(p), compression }
  }
}

export function launch(hand: V, x: number, y: number, azimuth: number, speed: number) {
  const aim: V = [x * 1.12, .184 + y * .43, 1]
  const path = new Flight(fromLocal(hand, azimuth), fromLocal(aim, azimuth), .523, speed, 40)
  return { path, landing: new Landing(path.exit) }
}

/** Return towards a particular point on the paving. The last short run
 * on the bricks is tangent to the outgoing geodesic, braking to rest. */
export function rolling(from: V, to: V, speed: number) {
  const arc = new Flight(from, to, -station(to), speed)
  const step = mul(unit([arc.exit.speed[0], 0, arc.exit.speed[2]]), .186)
  const stop = add(to, step)
  function at(t: number): Point {
    if (t < arc.duration) return arc.at(Math.max(0, t))
    const p = sub(stop, mul(step, (1 - clamp((t - arc.duration) / .41)) ** 2))
    return { p, l: -station(p) }
  }
  return { arc, stop, at }
}
