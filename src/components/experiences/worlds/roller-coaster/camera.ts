import * as T from 'three'
import { V, type Point } from './geometry'
import { CIRCLE, clamp, CREST, DROP, mix, smooth } from './model'
import { INITIAL, type Ride } from './ride'
import { onRail } from './track'

type View = { subject: Point; x: number; y: number; az: number; pitch: number; field: number; dist: number }
export type Screen = { x: number; y: number }
const interpolate = (from: View, to: View, t: number): View => ({
  subject: from.subject.map((a, i) => mix(a, to.subject[i], t)) as Point,
  x: mix(from.x, to.x, t),
  y: mix(from.y, to.y, t),
  az: mix(from.az, to.az, t),
  pitch: mix(from.pitch, to.pitch, t),
  field: mix(from.field, to.field, t),
  dist: mix(from.dist, to.dist, t),
})
export class Lens {
  eye = new T.PerspectiveCamera(40, 1, 0.12, 970)
  private view?: View
  private origin?: View
  private target?: View
  private shot = ''
  private t = 0
  w = 1
  h = 1
  zoom = 1
  get upright() {
    return this.w / this.h < 0.9 || (this.w <= 720 && this.h > 510)
  }
  get low() {
    return this.h <= 510 && this.w > this.h
  }
  get progress() {
    return smooth(this.t)
  }
  get transition() {
    return this.t < 1
  }
  get focus() {
    return 1 - smooth(((this.view?.dist ?? 10) - 10) / 50)
  }
  get position() {
    return this.view?.subject ?? ([0, 0, 0] as Point)
  }
  private plan(ride: Ride, shot: string): View {
    const a = this.w / this.h,
      phone = this.upright,
      small = this.low
    if (shot === 'near') {
      const u = (ride.train.s - INITIAL) / -INITIAL
      return {
        subject: onRail(ride.course.rail, ride.train.s + (phone ? 3.35 : 2.98) - 0.39 * u, 0.87),
        x: phone ? 0.515 + 0.026 * u : (small ? 0.71 : 0.676) + 0.058 * u,
        y: phone ? 0.556 - u * 0.063 : (small ? 0.462 : 0.456) - u * 0.053,
        az: (phone ? 0.762 : 0.701) - 0.048 * u,
        pitch: (phone ? 0.189 : 0.177) + 0.088 * u * u,
        field: phone ? 51 : 39,
        dist: phone ? 4.5 / Math.min(0.58, a) + 3.62 * u * u : Math.max(9.28, 15.66 / a) + u * u * 2.74,
      }
    }
    if (shot === 'wide') {
      const az = phone ? 1.064 : 0.918,
        field = phone ? 21 : 33
      const span = phone ? Math.max(73, 60 / a) : Math.max(small ? 78 : 61, 96 / a)
      const dist = span / (2 * Math.tan((field * Math.PI) / 360))
      const follow = smooth((ride.train.s - ride.course.summit + 11) / 35)
      return {
        subject: [50 + follow * (phone ? 15 : 16), 16.2, 0],
        x: phone ? 0.471 : small ? 0.556 : 0.497,
        y: phone ? (this.h < 712 ? 0.628 : 0.575) : small ? 0.577 : 0.581,
        az,
        pitch: Math.asin((CREST - 16.2) / dist),
        dist,
        field,
      }
    }
    if (shot === 'compare') {
      const exit = ride.playing || ride.finished ? smooth((ride.elapsed - 2.81) / 1.21) * ride.shape : 0
      const field = phone ? 31 : 27,
        span = Math.max(small ? 48 : 39, ((phone ? 57 : 72) + exit * 10) / a)
      return {
        subject: [(CIRCLE + DROP) / 2 + exit * (phone ? 5.8 : 3.6), 13, 0],
        x: phone ? 0.501 : small ? 0.638 : 0.583,
        y: phone ? (this.h < 695 ? 0.598 : 0.568) : 0.524,
        az: 0,
        pitch: 0.043,
        dist: span / (2 * Math.tan((field * Math.PI) / 360)),
        field,
      }
    }
    return {
      subject: [DROP, 22.7, 0],
      x: phone ? 0.5 : small ? 0.708 : 0.647,
      y: phone ? 0.565 : 0.48,
      az: small ? -0.216 : -0.102,
      pitch: -0.029,
      field: phone ? 49 : 35,
      dist: phone ? 11.35 / a : small ? Math.max(16.1, 30.75 / a) : Math.max(13.7, 23.6 / a),
    }
  }
  update(ride: Ride, dt: number) {
    const shot = ride.page === 'lift' && !ride.ready ? 'near' : ride.page === 'loops' ? 'compare' : ride.page === 'top' ? 'top' : 'wide'
    const desired = this.plan(ride, shot)
    if (!this.view || ride.calm) {
      this.origin = desired
      this.view = desired
      this.t = 1
      this.shot = shot
    }
    if (shot !== this.shot) {
      this.origin = this.view
      this.shot = shot
      this.t = 0
      this.zoom = 1
    }
    this.target = desired
    this.t = clamp(this.t + dt / 1.27)
    const t = this.progress
    const view = (this.view = interpolate(this.origin!, this.target, t))
    const path = Math.abs(this.origin!.subject[0] - view.subject[0])
    // Between distant close-ups pull back far enough to keep the line of track in frame.
    if (this.t < 1 && path > 0 && Math.abs(this.origin!.subject[0] - desired.subject[0]) > 100) {
      const arc = Math.sin(t * Math.PI)
      view.dist += Math.max(0, 124 - view.dist) * arc
      view.pitch = mix(view.pitch, 0.177, arc)
      view.subject[1] = mix(view.subject[1], 15.9, arc)
    }
    const { eye, w, h } = this
    const { subject, x, y, az, pitch, field, dist } = view
    const d = dist / this.zoom
    eye.position
      .set(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch))
      .multiplyScalar(d)
      .add(V(...subject))
    eye.lookAt(...subject)
    eye.fov = field
    eye.aspect = w / h
    eye.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h)
    eye.updateMatrixWorld()
  }
  screen(p: Point): Screen {
    const v = V(...p).project(this.eye)
    return { x: ((1 + v.x) * this.w) / 2, y: ((1 - v.y) * this.h) / 2 }
  }
}
