import * as T from 'three'
import { clamp, smooth, balanceHz } from './model'
import { gesture, duration, pose, projection, resonance } from './motion'
import { poses, seat } from './placement'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import type { Piece } from '~/lib/cabinet'
import type { Exhibit } from './objects'

export type View = { w: number; h: number; total: number; scroll: number; eye: T.PerspectiveCamera }
export type Spot = ReturnType<typeof project>

export function project(id: Piece, place: number[], view: View, parent?: T.Object3D) {
  const { w, total, eye } = view
  const { x, y, z, tilt, turn, roll } = seat(id, place)
  const origin = new T.Vector3(x, y, z)
  if (parent) parent.localToWorld(origin)
  const p = origin.clone().applyMatrix4(eye.matrixWorldInverse)
  const q = eye.quaternion.clone().invert()
  if (parent) q.multiply(parent.getWorldQuaternion(new T.Quaternion()))
  q.multiply(new T.Quaternion().setFromEuler(new T.Euler(tilt, turn, roll, 'YXZ')))
  const focal = total * 0.5 * eye.projectionMatrix.elements[5]
  const px = focal / -p.z
  return { x: w / 2 + p.x * px, y: total / 2 - p.y * px, size: place[3] * px, q, focal, depth: -p.z, origin }
}

// The holding camera starts with the shelf's exact projected pose. Bringing
// something closer changes perspective continuously, including on a scrolled
// phone. At rest a fingertip can still reach the bottom of the screen.
export function frameFor(id: Piece, w: number, h: number) {
  const slim = h < 500
  // A gust lifts a corner of the canopy. In portrait it reaches the
  // same columns as the wordmark and the three controls.
  const above = slim ? 15 : w < h ? (id === 'typhoon-eye' ? 94 : 79) : Math.min(h * 0.076, 72)
  const below = slim ? 104 : Math.min(195, Math.max(185, h * 0.216))
  const room = Math.max(90, h - above - below)
  const upright = smooth((h / w - 1.14) / 0.415)
  const span = (across: number, tall: number) => T.MathUtils.lerp(across, tall, upright)
  const horizontal = Math.min(w * (w < h ? 0.878 : 0.66), room * 1.5)
  // In portrait let the date read along the lower edge of the slide.
  const long = ['sewing-machine', 'ear', 'car-teardown', 'power-grid', 'deep-dive'].includes(id)
  // Allow for the corners that rotate towards the eye. In portrait,
  // undo the lateral shift of the prism before the left edge meets the frame.
  const across = id === 'moon-voyage' || id === 'rainbow' ? 0.77 : id === 'watch-movement' ? 0.831 : 0.864
  const depth = id === 'campfire' || id === 'moon-voyage' ? 0.813 : 0.882
  const size = long
    ? Math.min(room * 0.918, w * (id === 'ear' ? 1.51 : 1.16))
    : id === 'typhoon-eye'
      ? Math.min(room * 0.958, w * 2.06)
      : id === 'lock'
        ? span(horizontal, Math.min(w * 1.22, room * 0.973))
        : id === 'snowflake'
          ? span(Math.min(horizontal, w * 0.775), Math.min(w * 1.405, room * 0.877))
          : id === 'bee-swarm'
            ? Math.min(room * 1.086, w * 0.881)
            : Math.min(room * depth, w * across)
  const roll = long
    ? span(pose[id][2], id === 'ear' ? -0.316 : -0.224)
    : id === 'snowflake'
      ? span(pose[id][2], -1.343)
      : id === 'lock'
        ? span(pose[id][2], -0.999)
        : pose[id][2]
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
  private time = 0
  private previous = 0
  private beat = 0
  private started = -Infinity
  private amount = 0
  private begin = 0
  private end = 0
  private pulse = 0
  private active = false
  private flowing = false
  private bend = new T.Vector2()
  lift = 0
  returning = false
  zoom = 1
  constructor(public exhibit: Exhibit) {
    this.id = exhibit.item.id
    this.scene.add(exhibit.object)
    if (this.id === 'power-grid') this.started = this.start + 490
  }
  get panToWindow() {
    return this.id === 'rainbow' ? smooth(this.lift) * (0.39 + 0.61 * this.amount) : 0
  }
  get backlight() {
    if (this.id === 'snowflake') return this.lift * (0.38 + 0.62 * this.amount)
    if (this.id === 'vegetation-atlas') return this.lift * 0.861 * this.amount
    return 0
  }
  bow(out: T.Vector2) {
    return out.copy(this.bend).multiplyScalar(this.lift)
  }
  // Project the two ends of the sleeve instead of assuming that the
  // matchbox is upright. Leave the printed face free for normal rotation.
  matchGrip(point: T.Vector2, w: number, h: number) {
    if (this.id !== 'campfire' || !this.resting || this.active || this.returning) return
    const end = (y: number) => {
      const p = new T.Vector3(0, y, 0).applyMatrix4(this.exhibit.object.matrixWorld).project(this.camera)
      return new T.Vector2((p.x + 1) * w * 0.5, (1 - p.y) * h * 0.5)
    }
    const top = end(35.5),
      axis = end(-35.5).sub(top)
    const length = axis.length()
    if (length < 56) return
    axis.divideScalar(length)
    const along = point.clone().sub(top).dot(axis) / length
    if (along > 0.23 && along < 0.77) return
    const initial = this.amount,
      travel = clamp(length * 0.47, 54, h * 0.23)
    let sliding = false
    return {
      drag: (p: T.Vector2) => {
        const delta = p.clone().sub(point)
        const stroke = delta.dot(axis)
        const to = clamp(initial + stroke / travel)
        if (!sliding && (to === initial || Math.abs(stroke) < 0.79 * delta.length())) return false
        sliding = true
        this.started = -Infinity
        this.amount = this.begin = this.end = to
        return true
      },
      finish: (cancel: boolean) => (sliding ? (cancel ? initial : this.amount) >= 0.5 : undefined),
    }
  }
  trigger(open?: boolean) {
    this.started = performance.now()
    this.begin = this.amount
    // Ring again or send a fresh gust through the parachute.
    const repeat = ['power-grid', 'typhoon-eye', 'ear', 'car-teardown', 'volcano'].includes(this.id)
    this.end = open === undefined ? (this.end && !repeat ? 0 : 1) : Number(open)
    if (this.id === 'volcano') this.begin = 0
    this.active = true
    return this.end === 1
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
    if (this.id === 'lock') return box(30, 9.89, 1.16)
    if (!['watch-movement', 'qingming-scroll', 'tshirt-world'].includes(this.id)) {
      for (const child of root.children) {
        const mesh = child as T.Mesh
        if (!mesh.visible) continue
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        const box = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix).expandByScalar(pad)
        if (ray.intersectsBox(box)) return true
      }
      return false
    }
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
    const transit = worldPrefersReducedMotion() ? 1 : this.returning ? 800 : 810
    const elapsed = Math.max(0, now - this.start)
    const t = clamp(elapsed / Math.max(1, transit * Math.abs(this.distance)))
    this.phase = this.from + t * this.distance
    this.lift = smooth(this.phase)
    if (!this.returning && t >= 1) this.resting = true
    this.previous = this.time || now
    this.time = now
    const quiet = worldPrefersReducedMotion()
    const dt = Math.max(0, (now - this.started) * 0.001)
    const distance = this.id === 'campfire' ? Math.max(0.09, Math.abs(this.end - this.begin)) : 1
    const u = quiet ? 1 : clamp((dt * 1000) / (duration(this.id) * distance))
    const z = smooth(u)
    this.amount = this.begin + (this.end - this.begin) * z
    this.pulse = quiet ? 0 : resonance(this.id, dt, 0)
    this.active =
      !quiet &&
      (u < 1 ||
        Math.abs(this.pulse) > 0 ||
        (this.id === 'power-grid' && dt < 1.95) ||
        (this.id === 'ear' && dt < 3.4) ||
        (this.id === 'typhoon-eye' && dt < 2.75))
    if (this.id === 'car-teardown' || this.id === 'typhoon-eye') {
      const decay = quiet ? 1 : smooth((dt - 1.41) / 0.926)
      this.amount = quiet ? this.end : this.amount * (1 - decay)
      this.active = !quiet && dt < 2.34
    }
    if (this.id === 'watch-movement')
      this.beat += Math.min(now - this.previous, 100) * Math.PI * 2 * balanceHz * 0.001 * (1 - 0.82 * this.amount)
    return this.returning && t >= 1
  }
  get moving() {
    return (
      this.returning ||
      this.active ||
      this.flowing ||
      !this.resting ||
      (this.id === 'watch-movement' && !worldPrefersReducedMotion())
    )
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
    const amount = this.amount * lift,
      pulse = this.pulse * lift
    const move = gesture(id, amount, pulse)
    if (id === 'rainbow') move.x *= 0.187 + 0.813 * smooth((w / h - 0.846) / 0.63)
    if (id === 'deep-dive') {
      // Keep the mouth and the foot of the sample vial in view as it tips.
      const fit = Math.min(1, (0.867 * w) / frame.size)
      move.ratio *= 1 - (1 - fit) * smooth(amount * 1.74)
    }
    const size = T.MathUtils.lerp(spot.size, frame.size * this.zoom * move.ratio, lift)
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
    this.target.setFromEuler(new T.Euler(tilt + move.tilt, turn + move.turn, frame.roll + move.roll, 'YXZ'))
    const end = this.spin.clone().multiply(this.target)
    if (id === 'tshirt-world') {
      // Only the common face is reproduced. Stop at a grazing view of
      // the interrupted milling even after a compound drag.
      const v = new T.Vector3(0, 0, 1).applyQuaternion(end)
      if (v.z < 0.175) {
        const axis = new T.Vector3(v.y, -v.x, 0)
        if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0)
        const limit = new T.Quaternion().setFromAxisAngle(axis.normalize(), Math.acos(clamp(v.z, -1, 1)) - 1.395)
        end.premultiply(limit)
        this.spin.copy(end).multiply(this.target.clone().invert())
      }
    }
    if (id === 'rainbow') projection(end, this.bend)
    root.quaternion.slerpQuaternions(spot.q, end, lift).premultiply(camera.quaternion)
    if (move.x || move.y) {
      // Centre the newly exposed part of a specimen rather than its hinge.
      const shift = new T.Vector3(move.x, move.y, 0).applyQuaternion(
        id === 'rainbow' ? camera.quaternion : root.quaternion,
      )
      root.position.addScaledVector(shift, size * pixel)
    }
    exhibit.act(amount, pulse)
    if (exhibit.soil) {
      const up = new T.Vector3(0, 1, 0).applyQuaternion(root.quaternion.clone().invert())
      this.flowing = exhibit.soil.update(
        up,
        Math.min(0.086, (this.time - this.previous) * 0.001),
        worldPrefersReducedMotion(),
      )
    }
    if (id === 'watch-movement') exhibit.turn(worldPrefersReducedMotion() ? 0 : 0.685 * Math.sin(this.beat) * lift)
  }
}
