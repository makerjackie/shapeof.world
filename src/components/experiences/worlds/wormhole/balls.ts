import type { Effect } from './ambience'
import { BALL, FROST, fromLocal, launch, rolling, station, type Point } from './flight'
import { GROUND, type V } from './geometry'
import { between, MOUTH, radius, startOfArc, START } from './model'
import { clamp, lerp, smooth, type Frame } from './projection'

export const shotPattern = /^-?\d{1,5}(_-?\d{1,5}){7}$/
export type Cue = (name: Effect | 'cross' | 'limit', level: number, pan: number) => void
export type Body = Point & {
  radius: number; frost: boolean; spin: number; compression: number; opacity: number
}
export type Cast = { bodies: Body[]; snow: number[]; wet: number[] }
export type Toss = { x: number; y: number; speed: number; angle: number; hand: V }
export function resting(width: number, height: number): V {
  return width < .9*height ? [-.83, GROUND+BALL, -.07] : [-1.316, GROUND+BALL, .055]
}

export const parked: V = [-2.137, GROUND + BALL, -1.989]
export const finish = 8.75

export function hand(width: number, height: number): V {
  const tall = width < .9 * height
  return [tall ? -.285 : -.542, tall ? -.502 : -.45, radius(START) - 1.16]
}

function red(at: Point, spin: number, compression = 0, opacity = 1): Body {
  return { ...at, frost: false, radius: BALL, spin, compression, opacity }
}

export function inHand(p: V, angle: number, opacity: number) {
  return red({ p: fromLocal(p, angle), l: -station(p) }, .27 + p[1] * 2, 0, opacity)
}

export class Shot {
  private readonly flight: ReturnType<typeof launch>
  private readonly snowball: ReturnType<typeof rolling>
  private readonly home: ReturnType<typeof rolling>
  private readonly firstIce: number
  private readonly melt: number
  age = 0
  returning = -1

  constructor(readonly aim: Toss) {
    const { x, y, angle, speed, hand } = aim
    this.flight = launch(hand, x, y, angle, speed)
    const { path, landing } = this.flight
    const begin: V = [.27 - .84*x, GROUND+FROST, 2.87 + y*.26]
    const end: V = [1.352 - .08*x, GROUND+FROST, -1.02 + .109*y]
    this.snowball = rolling(fromLocal(begin, angle), fromLocal(end, angle), 3.35)
    this.home = rolling(landing.rest, parked, 4.28)
    this.firstIce = path.duration + landing.hops[2].end + .067
    this.melt = this.firstIce + this.snowball.arc.duration + .22
  }

  get landed() { return this.age >= this.flight.path.duration + this.flight.landing.hops[0].end }
  get homeAgain() { return this.returning >= this.home.arc.duration }
  get thawing() { return this.age >= this.melt }
  get moving() {
    return this.age < finish || (this.returning >= 0 && this.returning < this.home.arc.duration + .41)
  }

  // In reduced motion, choosing another view settles events that would
  // otherwise keep moving off screen. Do not replay the contacts in a burst.
  settle(home: boolean) {
    this.age = finish
    if (home) this.returning = 3
  }

  advance(dt: number, returning: boolean, cue?: Cue) {
    const was = this.age
    this.age = Math.min(finish, was + dt)
    const arrives = (t: number) => was < t && this.age >= t
    const { path, landing } = this.flight
    if (arrives(path.crossing)) cue?.('cross', .28, 0)
    for (const h of landing.hops) {
      if (arrives(path.duration + h.end)) cue?.('snow', clamp(h.impact / 5), this.aim.x * .47)
    }
    if (arrives(this.melt - .22)) cue?.('brick', .38, .42)
    if (arrives(this.melt)) cue?.('thaw', 1, .42)
    if (returning && this.age >= this.flight.path.duration + this.flight.landing.settled && this.returning < 0) this.returning = 0
    if (this.returning >= 0) {
      const last = this.returning
      this.returning = Math.min(3, last + dt)
      if (last < this.home.arc.duration && this.returning >= this.home.arc.duration) cue?.('brick', .77, -.25)
    }
  }

  put(cast: Cast) {
    const { path, landing } = this.flight
    const time = this.age - path.duration
    const bounce = time >= 0 ? landing.at(time) : undefined
    const returning = this.returning >= 0
    const point = returning ? this.home.at(this.returning) : bounce || path.at(this.age)
    const motion = Math.min(this.age, path.duration + landing.settled)
    const spin = 6.1 * motion + Math.min(Math.max(0, this.returning), this.home.arc.duration + .41) * 9
    cast.bodies.push(red(point, spin, bounce?.compression))
    for (const [i, h] of landing.hops.entries()) {
      if (time < h.end) continue
      const depth = smooth(0, .046, time - h.end)
      cast.snow.push(h.mark[0], -h.mark[2], [.207, .15, .11][i], depth * (1 - i * .235))
    }
    if (point.l > 0) cast.snow.push(point.p[0], -point.p[2], -.186, smooth(.92, .09, point.p[1] - GROUND))
    if (returning && point.l < 0) cast.wet.push(point.p[0], point.p[2], 0, .9)
    if (this.age < this.firstIce) return
    const t = this.age - this.firstIce
    const ice = this.snowball.at(t)
    const thawed = smooth(this.melt, this.melt + 3.957, this.age)
    const r = FROST * Math.sqrt(1 - thawed)
    if (this.thawing) {
      ice.p[1] = GROUND + r * (1 - .64 * thawed)
      ice.l = -station(ice.p)
    }
    if (thawed < .9999) {
      cast.bodies.push({ ...ice, radius: r, frost: true, spin: -Math.min(t, this.snowball.arc.duration + .4) * 11,
        compression: .49 * thawed, opacity: 1 - smooth(.942, 1, thawed) })
    }
    if (ice.l < 0) cast.wet.push(ice.p[0], ice.p[2], .244 * Math.sqrt(thawed),
      smooth(.88,.135,ice.p[1] - GROUND) * (1 - thawed))
  }

  encode() {
    const { x, y, speed, angle, hand } = this.aim
    return [x, y, speed, angle, hand[0], hand[1], this.age, this.returning].map(v => Math.round(1000*v)).join('_')
  }

  static read(value: string) {
    if (!shotPattern.test(value)) return
    const [x,y,speed,angle,a,b,t,back] = value.split('_').map(k => Number(k) / 1000)
    const shot = new Shot({ x: clamp(x,-1,1), y: clamp(y,-1,1), speed: clamp(speed,2.37,4.24),
      angle: clamp(angle,-Math.PI,Math.PI), hand: [clamp(a,-.8,.8),clamp(b,-.67,.62),radius(START)-1.16] })
    shot.age = clamp(t,0,finish)
    shot.returning = back < 0 ? -1 : clamp(back,0,3)
    return shot
  }
}

/** Project a finite moving body along the primary ray. b/(r sin β)
 * is the tangential magnification of a short arc on the object's sphere. */
export function imageOf(body: Body, view: Frame, mirror = false) {
  const { angle, turn, reverse, open, f, size } = view
  const { p, l } = body
  const x = p[0] * Math.cos(angle) - p[2] * Math.sin(angle)
  const y = mirror ? 2*GROUND - p[1] : p[1]
  const z = p[0] * Math.sin(angle) + p[2] * Math.cos(angle)
  const side = Math.max(.000001, Math.hypot(x,y))
  const beta = Math.atan2(side, z)
  const distance = Math.hypot(side, z)
  const m = size === 1 && view.a === MOUTH.a && view.M === MOUTH.M ? MOUTH
    : { rho: size, a: size * view.a, M: size * view.M }
  const target = mirror || m !== MOUTH ? Math.sign(l)*startOfArc(distance,m) : l
  const eye = (reverse ? -1 : 1)*view.l*size
  const R = view.r*size
  const { impact, inward, derivative } = between(eye, target, Math.max(.0001, beta), m)
  const throughClosing = eye < 0 && l > 0 && open < 1
  if (throughClosing && open < .002) return
  const support = throughClosing ? open : 1
  const b = support * (beta < .0001 ? impact*beta/.0001 : impact)
  const sign = (eye > 0 ? -1 : 1) * (inward ? 1 : -1)
  let front = sign*Math.sqrt(Math.max(0, R*R-b*b))
  let u = x*b/side, v = y*b/side
  let mag = support * impact / Math.max(distance*.0001, side)
  if (open < 1 && l < 0) {
    const k = smooth(0,.95,open)
    const rectilinear = R/Math.max(.001,Math.hypot(side,R-z))
    front = lerp((R-z)*rectilinear,front,k)
    u = lerp(x*rectilinear,u,k)
    v = lerp(y*rectilinear,v,k)
    mag = lerp(rectilinear,mag,k)
  }
  const c = Math.cos(turn*Math.PI), s = Math.sin(turn*Math.PI)
  const depth = front*c+u*s
  if (depth <= .013) return
  const scale = f/depth
  const px = view.cx + (u*c-front*s)*scale, py = view.cy + v*scale
  // Limit the caustic of a finite sphere aligned with the polar axis.
  const bound = R / Math.max(.48, Math.hypot(side, R-z))
  const radius = scale * body.radius * Math.min(support*1.45*bound, mag)
  if (px < -radius || px > view.width+radius || py < -radius || py > view.height+radius || radius < .22) return
  // The two axes of a lensed sphere generally have different lengths.
  // At a grazing ray the tangential image can remain large, even though
  // the meridional image and the distance to the snow have shrunk to a
  // sliver. Differentiate sin ψ=b/R and project the meridian perpendicular
  // to the arriving ray at the ball, where cos χ=√(1-b²/r²).
  const eyeCos = Math.sqrt(Math.max(0, 1 - (impact/R)**2))
  const leg = Math.sqrt(Math.max(0, distance**2 - impact**2))
  const ratio = derivative / Math.max(.000001, eyeCos*leg*mag)
  const anisotropy = (1-clamp(ratio,.014,1)) * smooth(.04,.17,eyeCos)
    * smooth(.014,.074,leg) * smooth(.0,.12,beta) * smooth(.28,1,open)
  // The direction around the apparent ring, including an off-axis turn.
  const tx = -y*(c-s*(px-view.cx)/f), ty = x+y*s*(py-view.cy)/f
  const len = Math.max(.000001, Math.hypot(tx,ty))
  return { x: px, y: py, radius, axis: [-ty/len,tx/len] as const, anisotropy }
}
