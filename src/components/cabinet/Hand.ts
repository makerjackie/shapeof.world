import * as T from 'three'
import { clamp, smooth, balanceHz } from './model'
import { poses, seat } from './placement'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import type { Piece } from '~/lib/cabinet'
import type { Exhibit } from './objects'

export type View = { w: number; h: number; total: number; scroll: number; eye: T.PerspectiveCamera }
export type Spot = ReturnType<typeof project>

export function project(id: Piece, place: number[], view: View) {
  const { w, total, eye } = view
  const { x, y, z, tilt, turn, roll } = seat(id, place)
  const origin = new T.Vector3(x, y, z)
  const p = origin.clone().applyMatrix4(eye.matrixWorldInverse)
  const q = eye.quaternion
    .clone()
    .invert()
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(tilt, turn, roll, 'YXZ')))
  const focal = total * 0.5 * eye.projectionMatrix.elements[5]
  const px = focal / -p.z
  return { x: w / 2 + p.x * px, y: total / 2 - p.y * px, size: place[3] * px, q, focal, depth: -p.z, origin }
}

// The holding camera starts with the shelf's exact projected pose. Bringing
// something closer changes perspective continuously, including on a scrolled
// phone. At rest a fingertip can still reach the bottom of the screen.
const pose = {
  lock: [0.437, 0.136, -0.33],
  snowflake: [-0.126, 0.1, 0.105],
  'watch-movement': [-0.325, -0.427, 0.115],
  'qingming-scroll': [-0.151, 0.172, 0.022],
  'typhoon-eye': [0.097, 0.121, -0.113],
}
export function frameFor(id: Piece, w: number, h: number) {
  const slim = h < 500
  const above = slim ? 15 : Math.min(h * 0.076, 72)
  const below = slim ? 104 : Math.min(195, Math.max(185, h * 0.216))
  const room = Math.max(90, h - above - below)
  const upright = smooth((h / w - 1.14) / 0.415)
  const span = (across: number, tall: number) => T.MathUtils.lerp(across, tall, upright)
  const horizontal = Math.min(w * (w < h ? 0.878 : 0.66), room * 1.5)
  // In portrait let the date read along the lower edge of the slide.
  const size =
    id === 'typhoon-eye'
      ? Math.min(room * 0.958, w * 2.06)
      : id === 'lock'
        ? span(horizontal, Math.min(w * 1.22, room * 0.973))
        : id === 'snowflake'
          ? span(horizontal, Math.min(w * 1.405, room * 0.877))
          : Math.min(room * 0.882, w * 0.864)
  const roll = id === 'snowflake' ? span(pose[id][2], -1.343) : id === 'lock' ? span(pose[id][2], -0.999) : pose[id][2]
  return { x: w / 2, y: above + room / 2, size, roll }
}

export class Hand {
  readonly id: Piece
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(35, 1, 1, 30000)
  readonly spin = new T.Quaternion()
  private readonly pivot = new T.Vector2()
  private readonly target = new T.Quaternion()
  private readonly front = new T.Quaternion()
  private start = performance.now()
  private phase = 0
  private from = 0
  private distance = 1
  private resting = false
  private firstBeat = this.start
  private time = 0
  lift = 0
  returning = false
  zoom = 1
  constructor(readonly exhibit: Exhibit) {
    this.id = exhibit.item.id
    this.scene.add(exhibit.object)
  }
  // Test a ray in the object's own coordinates. A tilted slide is still
  // tappable along its entire length, including after a two-finger zoom.
  contains(point: T.Vector2, w: number, h: number) {
    const root = this.exhibit.object
    const caster = new T.Raycaster()
    caster.setFromCamera(new T.Vector2((point.x / w) * 2 - 1, 1 - (point.y / h) * 2), this.camera)
    const ray = caster.ray.applyMatrix4(root.matrixWorld.clone().invert())
    const pad = (12 * poses[this.id][0]) / (frameFor(this.id, w, h).size * this.zoom)
    if (this.id === 'typhoon-eye') {
      const v = (y: number) => new T.Vector3(0, y, 0)
      return (
        ray.distanceSqToSegment(v(-320), v(-56)) < (23 + pad) ** 2 ||
        ray.distanceSqToSegment(v(-43), v(204)) < (pad + 4) ** 2 ||
        ray.distanceToPoint(v(271)) < 143 + pad
      )
    }
    const box = (x: number, y: number, z: number) => {
      const max = new T.Vector3(x, y, z).addScalar(pad)
      return ray.intersectsBox(new T.Box3(max.clone().negate(), max))
    }
    if (this.id === 'snowflake') return box(38, 13, 1.52)
    if (this.id === 'lock') return box(26.78, 9.89, 1.16)
    const r = poses[this.id][0] * 0.5
    return box(r, r, this.id === 'watch-movement' ? 3.24 : 1.4) && ray.distanceToPoint(new T.Vector3()) < r + pad
  }
  rotate(x: number, y: number) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(y, x, 0, 'YXZ'))
    this.spin.premultiply(q).normalize()
  }
  magnify(k: number, px: number, py: number, w: number, h: number, dx = 0, dy = 0) {
    const { x, y, size } = frameFor(this.id, w, h)
    const z = clamp(this.zoom * k, 1, this.id === 'typhoon-eye' ? 4.1 : 3.25)
    const adjust = (v: number, focus: number) => {
      const span = size * (z - 1) * 0.51
      return clamp(focus + ((v - focus) * z) / this.zoom, -span, span)
    }
    this.pivot.set(adjust(this.pivot.x + dx, px - x), adjust(this.pivot.y + dy, py - y))
    this.zoom = z
  }
  resetView() {
    this.spin.identity()
    this.zoom = 1
    this.pivot.set(0, 0)
  }
  release() {
    if (this.returning) return
    this.returning = true
    this.from = this.phase
    this.distance = -this.phase
    this.start = performance.now()
  }
  advance(now: number) {
    const duration = worldPrefersReducedMotion() ? 1 : this.returning ? 800 : 810
    const elapsed = Math.max(0, now - this.start)
    const t = clamp(elapsed / Math.max(1, duration * Math.abs(this.distance)))
    this.phase = this.from + t * this.distance
    this.lift = smooth(this.phase)
    if (!this.returning && t >= 1) this.resting = true
    this.time = now
    return this.returning && t >= 1
  }
  get moving() {
    return this.returning || !this.resting || (this.id === 'watch-movement' && !worldPrefersReducedMotion())
  }
  update(spot: Spot, view: View) {
    const { w, h, scroll } = view,
      { camera, lift, exhibit, id } = this
    const frame = frameFor(id, w, h)
    const focal = T.MathUtils.lerp(spot.focal, Math.max(Math.max(w, h) * 1.62, frame.size * this.zoom * 1.3), lift)
    const distance = T.MathUtils.lerp(spot.depth, 1000, lift)
    const pixel = distance / focal
    camera.aspect = w / h
    camera.near = 0.235 * distance
    camera.far = 2 * distance
    camera.fov = (Math.atan((0.5 * h) / focal) * 360) / Math.PI
    camera.updateProjectionMatrix()
    const arc = Math.sin(Math.PI * lift) * Math.min(h, w) * (id === 'typhoon-eye' ? 0.057 : 0.087)
    const size = T.MathUtils.lerp(spot.size, frame.size * this.zoom, lift)
    const x = T.MathUtils.lerp(spot.x, frame.x + this.pivot.x, lift)
    const y = T.MathUtils.lerp(spot.y - scroll, frame.y + this.pivot.y, lift) - arc
    const root = exhibit.object
    // Keep the first vertex, view vector and reflection in the room's
    // coordinates until the object has really cleared its shelf.
    camera.quaternion.copy(view.eye.quaternion).slerp(this.front, lift)
    root.position.copy(spot.origin)
    root.position.x *= 1 - lift
    root.position.y += arc * pixel
    root.position.z = T.MathUtils.lerp(spot.origin.z, 269, lift)
    camera.position
      .set((w / 2 - x) * pixel, (y - h / 2) * pixel, distance)
      .applyQuaternion(camera.quaternion)
      .add(root.position)
    root.scale.setScalar((size / poses[id][0]) * pixel)
    const [tilt, turn] = pose[id]
    this.target.setFromEuler(new T.Euler(tilt, turn, frame.roll, 'YXZ'))
    const end = this.spin.clone().multiply(this.target)
    root.quaternion.slerpQuaternions(spot.q, end, lift).premultiply(camera.quaternion)
    if (id === 'watch-movement') {
      const beat = ((this.time - this.firstBeat) * Math.PI * 2 * balanceHz) / 1000
      exhibit.turn(worldPrefersReducedMotion() ? 0 : 0.685 * Math.sin(beat) * lift)
    }
  }
}
