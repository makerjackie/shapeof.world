/** The black hole without its gas wanders in front of the Milky Way. Drag the hole, or drag the sky. All directions are in the frame of the sky: x points at the centre of the Milky Way, z at its north pole. */
import type { StarView } from './journey'
import { about, after, apply, axes, between, cross, dot, even, flip, spin, sum, unit, type Turn, type V3 } from './turns'

const RAD = Math.PI / 180, CENTRE: V3 = [1, 0, 0], LAP = 60, MEETING = 13.5
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export class SkyWalk {
  calm = false
  held = false
  /** How the eye is turned, where the hole stands, and how far away it is. */
  eye: Turn = [0, 0, 0, 1]
  hole: V3 = CENTRE
  r = 30
  /** Tangents of half the angle across and up. */
  tan: [number, number] = [1, 1]
  private upright = false
  private clock = MEETING - 6
  private user: { eye: Turn; hole: V3 } | null = null
  private idle = 1e9; private share = 1; private zoom = 1
  private hold: { kind: 'hole' | 'sky'; x: number; y: number; px: number; py: number } | null = null
  private left = { kind: 'hole' as 'hole' | 'sky', axis: [0, 0, 1] as V3, w: 0 }

  resize(width: number, height: number) {
    const shape = width / height
    this.upright = height > width * 1.05
    // the ring always fits: 43 degrees across on a phone, 54 degrees tall on a desktop
    if (shape >= 1) { const y = Math.tan(27 * RAD) * Math.min(1, 1.6 / shape + .12); this.tan = [y * shape, y] } else { const x = Math.tan(21.5 * RAD) * Math.max(1, shape / .62); this.tan = [x, x / shape] }
  }

  /** Lets go of what the visitor did and starts shortly before the hole meets the centre of the Milky Way. */
  restart() { this.drop(); this.user = null; this.share = 1; this.zoom = 1; this.left.w = 0; this.clock = MEETING - (this.calm ? 2.2 : 6); this.r = this.path(this.clock).r; this.step(0) }

  restore({ eye, hole, r }: StarView) {
    this.drop()
    this.eye = eye
    this.hole = hole
    this.r = r
    this.zoom = this.path(this.clock).r / r
    this.mine()
  }

  private path(t: number) {
    // a figure of eight through the centre; time runs slowly at the crossing
    const w = 2 * Math.PI / LAP, x = w * (t - MEETING), ph = x - .3 * Math.sin(2 * x), sx = Math.sin(ph), sy = Math.sin(2 * ph)
    const roll = ((this.upright ? 57 : 24) + 2.2 * Math.sin(w * t * .5 + .6)) * RAD
    const off = this.upright ? [-4 * sx - 4.5 * sy, -29 * sx] : [27 * sx, -10 * sx + 8 * sy], at = this.upright ? [0, 1.5] : [4.5, 1.5]
    const r0 = unit(cross(CENTRE, [0, 0, 1])), u0 = cross(r0, CENTRE)
    const right = sum([Math.cos(roll), r0], [-Math.sin(roll), u0]), up = sum([Math.sin(roll), r0], [Math.cos(roll), u0])
    const place = (x: number, y: number) => unit(sum([1, CENTRE], [Math.tan(x * RAD), right], [Math.tan(y * RAD), up]))
    const f = place(off[0] * .16 - at[0], off[1] * .16 - at[1]), r = unit(sum([1, right], [-dot(right, f), f]))
    return { eye: axes(r, cross(r, f), flip(f)), hole: place(off[0], off[1]), r: 27 + 13 * (1 - Math.exp(-(off[0] ** 2 + off[1] ** 2) / 260)) }
  }

  private mine() { if (!this.user || this.share > 0) this.user = { eye: this.eye, hole: this.hole }; this.share = 0; this.idle = 0; this.left.w = 0 }
  private towards(x: number, y: number) { return unit([x * this.tan[0], y * this.tan[1], -1]) }
  /** Takes hold of what lies at this spot (-1..1): the hole when it is within `ring` of it, otherwise the sky. */
  grab(x: number, y: number, ring: number) {
    this.mine()
    const away = Math.acos(Math.min(1, dot(apply(this.eye, this.towards(x, y)), this.hole)))
    this.hold = { kind: away < ring * 1.15 ? 'hole' : 'sky', x, y, px: x, py: y }; this.held = true
  }
  pull(x: number, y: number) { if (this.hold) { this.hold.x = x; this.hold.y = y } }
  drop() {
    // A short swipe can begin and finish between two animation frames.
    // Apply its remaining distance before handing off to inertia.
    if (this.hold && this.user) {
      const { x, y, px, py } = this.hold
      if (x !== px || y !== py) this.move(1, 1 / 60)
      this.eye = this.user.eye
      this.hole = this.user.hole
    }
    this.hold = null
    this.held = false
  }
  zoomBy(k: number) { this.mine(); this.zoom = Math.min(2.2, Math.max(.6, this.zoom * k)) }
  /** Moves the hole across the picture, for the keyboard. */
  nudge(x: number, y: number) { this.mine(); this.drag('hole', unit([-y, x, 0]), Math.hypot(x, y) * RAD) }

  private drag(kind: 'hole' | 'sky', axis: V3, angle: number) {
    const user = this.user!
    if (kind === 'hole') user.hole = unit(spin(user.hole, apply(user.eye, axis), angle))
    else { const q = about(apply(user.eye, axis), -angle); user.eye = even(after(q, user.eye)); user.hole = unit(apply(q, user.hole)) }
  }

  private move(k: number, dt: number) {
    const hold = this.hold!
    const nx = hold.px + (hold.x - hold.px) * k, ny = hold.py + (hold.y - hold.py) * k
    const a = this.towards(hold.px, hold.py), b = this.towards(nx, ny)
    const c = cross(a, b), s = Math.hypot(...c), t = s < 1e-9 ? 0 : Math.atan2(s, dot(a, b))
    const axis: V3 = s < 1e-9 ? [0, 0, 1] : [c[0] / s, c[1] / s, c[2] / s]
    hold.px = nx
    hold.py = ny
    this.drag(hold.kind, axis, t)
    this.left = { kind: hold.kind, axis, w: !this.calm && dt > 0 ? Math.min(t / dt, 2.1) : 0 }
  }

  step(dt: number) {
    if (this.user) {
      if (this.hold) {
        this.idle = 0
        this.move(this.calm ? 1 : 1 - Math.exp(-dt * 16), dt)
      } else {
        this.idle += dt
        if (!this.calm && this.left.w > 1e-4) { this.drag(this.left.kind, this.left.axis, this.left.w * dt); this.left.w *= Math.exp(-dt * 1.7) }
      }
      this.share = this.calm ? 0 : smooth(9, 17, this.idle)
    }
    if (!this.calm) this.clock += dt * (this.user ? this.share : 1)
    const s = this.path(this.clock)
    if (this.user && this.share < 1) { this.eye = between(this.user.eye, s.eye, this.share); this.hole = unit(sum([1 - this.share, this.user.hole], [this.share, s.hole])) } else { this.user = null; this.eye = s.eye; this.hole = s.hole }
    if (this.share >= 1) this.zoom += (1 - this.zoom) * (1 - Math.exp(-dt * .25))
    const want = s.r / this.zoom
    this.r += (want - this.r) * (!this.calm && dt > 0 ? 1 - Math.exp(-dt * 5) : 1)
  }
}
