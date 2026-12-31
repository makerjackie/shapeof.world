import * as T from 'three'
import { FRONT, AXLE } from './experiments'
import { V, type Point } from './geometry'
import { CIRCLE, clamp, CREST, DROP, mix, smooth } from './model'
import { seatOffset } from './line'
import { INITIAL, type Ride } from './ride'
import { onRail } from './track'

type View = { subject: Point; x: number; y: number; az: number; pitch: number; field: number; dist: number }
export type Screen = { x: number; y: number }
const interpolate = (from: View, to: View, t: number): View => ({
  subject: from.subject.map((a, i) => mix(a, to.subject[i], t)) as Point,
  x: mix(from.x, to.x, t),
  y: mix(from.y, to.y, t),
  az: to.az + Math.atan2(Math.sin(from.az - to.az), Math.cos(from.az - to.az)) * (1 - t),
  pitch: mix(from.pitch, to.pitch, t),
  field: mix(from.field, to.field, t),
  dist: mix(from.dist, to.dist, t),
})
export class Lens {
  eye = new T.PerspectiveCamera(40, 1, 0.12, 970)
  private view?: View
  private exit?: T.Vector3
  private origin?: View
  private target?: View
  private shot = ''
  private t = 0
  w = 1
  h = 1
  zoom = 1
  seat = 0
  private targetSeat = 0
  private seatFrom = 0
  private swapping = 1
  private gaze = { turn: 0, pitch: 0 }
  private priorGaze = this.gaze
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
    return this.t < 1 || this.swapping < 1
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
    // Keep both the readings and the wheel tools clear of the polished
    // rail on short phones. Preserve the close framing on longer displays.
    const shortPhone = phone ? smooth((825 - this.h) / 185) : 0
    const line = ride.circuit
    if (shot === 'observer') {
      // The reduced-motion view never banks, looks down a drop or zooms.
      // Follow only the horizontal position of the chosen seat.
      const field = phone ? 28 : 31
      const span = Math.max(phone ? 87 : 67, (phone ? 45 : 84) / a)
      const position = line.route.rail.at(line.position)
      return {
        subject: [position.x + 3.65, 18, 0],
        x: phone ? 0.53 : 0.562,
        y: phone ? 0.611 : 0.553,
        pitch: 0.098,
        az: 0.451,
        field,
        dist: span / (2 * Math.tan((field * Math.PI) / 360)),
      }
    }
    if (shot === 'layout') {
      const width = phone ? (this.h < 713 ? 91 : 85) : small ? 215 : 200
      const field = phone ? 21 : 29
      const span = Math.max(phone ? 153 : 91, width / a)
      const dist = span / (2 * Math.tan((field * Math.PI) / 360))
      return {
        subject: [phone ? 105 : 139, 15, 0],
        x: phone ? 0.398 : small ? 0.578 : 0.466,
        y: phone ? 0.613 : small ? 0.625 : 0.591,
        pitch: phone ? 0.076 : 0.135,
        az: phone ? 1.274 : 0.874,
        dist,
        field,
      }
    }
    if (shot === 'platform') {
      return {
        subject: [phone ? 245.5 : 245.38, 6.43, 0.23],
        x: phone ? 0.469 : small ? 0.614 : 0.569,
        y: phone ? 0.565 : 0.493,
        az: phone ? 0.773 : 0.475,
        pitch: 0.082,
        field: phone ? 48 : 35,
        dist: phone ? 9.93 / a : Math.max(12.11, (small ? 21.89 : 19.82) / a),
      }
    }
    if (shot === 'pov') {
      const { route, train } = line,
        rail = route.rail
      const s = train.s + this.seat
      const p = rail.at(s)
      const travel = Math.sin(Math.PI * this.swapping)
      const head = onRail(rail, s + 0.046, 2.107 + 0.264 * smooth(-this.seat / 3.675) + travel * 1.44, -0.196)
      // A tangent-following camera has no bob or roll. A slight look down
      // keeps the front edge of the car in view as the ground falls away.
      const next = rail.at(s + 3.1)
      const tilt = mix(p.angle, next.angle, 0.42)
      // Ease back to the rail tangent when changing seats after a look around.
      // New head movement stays live during the transfer.
      const remaining = 1 - smooth(this.swapping)
      this.gaze = { turn: line.yaw + this.priorGaze.turn * remaining, pitch: line.pitch + this.priorGaze.pitch * remaining }
      const az = -Math.PI / 2 - this.gaze.turn
      const pitch = clamp((small ? 0.199 : 0.142) - tilt - this.gaze.pitch + 0.27 * travel, -1.4, 1.4)
      const field = phone ? 87 : Math.max(62, Math.min(79, 101 / a)),
        dist = 0.76
      return {
        subject: [
          head[0] - Math.sin(az) * Math.cos(pitch) * dist,
          head[1] - Math.sin(pitch) * dist,
          head[2] - Math.cos(az) * Math.cos(pitch) * dist,
        ],
        x: 0.5,
        y: phone ? 0.517 : 0.474,
        pitch,
        az,
        dist,
        field,
      }
    }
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
      const az = phone ? 1.067 : 0.918,
        field = phone ? 21.6 : 33
      const span = phone ? Math.max(90, (this.h < 690 ? 54.2 : 52.25) / a) : Math.max(small ? 78 : 61, 96 / a)
      const dist = span / (2 * Math.tan((field * Math.PI) / 360))
      const follow = smooth((ride.train.s - ride.course.summit + 11) / 35)
      return {
        subject: [phone ? 45 + follow * 18 : 50 + follow * 16, 16.2, 0],
        x: phone ? 0.446 : small ? 0.556 : 0.497,
        y: phone ? (this.h < 712 ? 0.623 : 0.648) : small ? 0.577 : 0.581,
        az,
        pitch: Math.asin((phone ? 22 : CREST - 16.2) / dist),
        dist,
        field,
      }
    }
    if (shot === 'spring') {
      const rail = ride.course.rail,
        s = ride.train.s + FRONT
      return {
        subject: onRail(rail, s, 1.11, 0.47),
        x: phone ? 0.48 : small ? 0.672 : 0.612,
        y: phone ? 0.591 : 0.493,
        az: 0.16,
        pitch: 0.076,
        field: phone ? 48 : 37,
        dist: phone ? Math.max(5.65, 3.64 / a) : Math.max(5.44, (small ? 10.82 : 9.06) / a),
      }
    }
    if (shot === 'wheels') {
      const rail = ride.course.rail,
        s = ride.train.s + FRONT + AXLE
      return {
        subject: onRail(rail, s, ride.axle.gap, 0.78),
        x: phone ? 0.433 : small ? 0.634 : 0.606,
        y: phone ? 0.567 + 0.067 * shortPhone : 0.494,
        az: -0.328,
        pitch: -0.128,
        field: phone ? 43 : 31,
        dist: phone ? Math.max(1.9 + 0.258 * shortPhone, 1.093 / a) : Math.max(1.64, (small ? 3.42 : 2.98) / a),
      }
    }
    if (shot === 'compare') {
      const exit = ride.playing || ride.finished ? smooth((ride.elapsed - 2.81) / 1.21) * ride.shape : 0
      const field = phone ? 31 : 27,
        span = Math.max(small ? 48 : 39, ((phone ? 57 : 72) + exit * 10) / a)
      return {
        subject: [(CIRCLE + DROP) / 2 + exit * (phone ? 5.8 : 3.6), 13, 0],
        x: phone ? 0.501 : small ? 0.638 : 0.583,
        y: phone ? (this.h < 695 ? 0.626 : 0.607) : 0.524,
        az: 0,
        pitch: 0.043,
        dist: span / (2 * Math.tan((field * Math.PI) / 360)),
        field,
      }
    }
    return {
      subject: [DROP, 22.54, 0.381],
      x: phone ? 0.5 : small ? 0.696 : 0.63,
      y: phone ? 0.595 + 0.068 * shortPhone : 0.47,
      az: -0.172,
      pitch: 0.027,
      field: phone ? 47 : 35,
      dist: phone ? Math.max(7.96 + 1.68 * shortPhone, 4.5 / a) : Math.max(6.36, (small ? 12.7 : 10.9) / a),
    }
  }
  update(ride: Ride, dt: number) {
    const shot =
      ride.page === 'build'
        ? 'layout'
        : ride.page === 'ride'
          ? ride.end
            ? 'platform'
            : ride.calm
              ? 'observer'
              : 'pov'
          : ride.page === 'spring' || ride.page === 'wheels'
            ? ride.page
            : ride.page === 'lift' && !ride.ready
              ? 'near'
              : ride.page === 'loops'
                ? 'compare'
                : ride.page === 'top'
                  ? 'top'
                  : 'wide'
    const aim = seatOffset(ride.circuit.seat)
    if (shot !== 'pov' || this.shot !== shot || ride.calm) {
      this.seat = this.seatFrom = this.targetSeat = aim
      this.swapping = 1
    } else if (aim !== this.targetSeat) {
      const { turn, pitch } = this.gaze
      this.priorGaze = { turn: Math.atan2(Math.sin(turn), Math.cos(turn)), pitch }
      this.targetSeat = aim
      this.seatFrom = this.seat
      this.swapping = 0
    }
    this.swapping = clamp(this.swapping + dt / 1.08)
    this.seat = mix(this.seatFrom, aim, smooth(this.swapping))
    const desired = this.plan(ride, shot)
    if (!this.view || ride.calm) {
      this.origin = desired
      this.view = desired
      this.t = 1
      this.shot = shot
    }
    if (shot !== this.shot) {
      this.exit = shot === 'platform' && this.shot === 'pov' ? this.eye.position.clone() : undefined
      this.origin = this.view
      this.shot = shot
      this.t = 0
      this.zoom = 1
    }
    this.target = desired
    this.t = clamp(this.t + dt / 1.27)
    const t = this.progress
    const view = (this.view = interpolate(this.origin!, this.target, t))
    const path = Math.abs(this.origin!.subject[0] - desired.subject[0])
    const acrossHills = shot === 'compare' && path > 44
    // Between distant close-ups pull back far enough to keep the line of track in frame.
    if (this.t < 1 && (path > 100 || acrossHills)) {
      const arc = Math.sin(t * Math.PI)
      view.dist += Math.max(0, 124 - view.dist) * arc
      view.pitch = mix(view.pitch, 0.177, arc)
      view.subject[1] = mix(view.subject[1], acrossHills ? 10.9 : 15.9, arc)
    }
    if (this.t < 1 && shot !== 'platform' && ((shot === 'pov' && this.origin!.dist > 2) || this.origin!.dist < 1)) {
      const arc = Math.sin(t * Math.PI)
      view.subject[1] += arc * 9.4
      view.pitch = mix(view.pitch, 0.21, arc)
    }
    const { eye, w, h } = this
    const { subject, x, y, az, pitch, field, dist } = view
    const d = dist / this.zoom
    eye.position
      .set(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch))
      .multiplyScalar(d)
      .add(V(...subject))
    // The path from the seat to the boardwalk must pass *under* the
    // seaward eave. Interpolating orbit radii would take us through the roof.
    if (this.exit && this.t < 1 && shot === 'platform') {
      const { az, pitch, dist } = desired
      const out = V(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch))
        .multiplyScalar(dist)
        .add(V(...desired.subject))
      eye.position.lerpVectors(this.exit, out, t)
      eye.position.y -= 0.25 * Math.sin(t * Math.PI)
    }
    eye.lookAt(...subject)
    eye.fov = field
    eye.aspect = w / h
    eye.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h)
    eye.updateMatrixWorld()
  }
  /** The share sheet takes a centred crop of 1080 × 918. Compose the
   * full edited line or both loop silhouettes inside that crop, without
   * moving the visitor's camera or restarting a run. */
  postcard(ride: Ride) {
    const build = ride.page === 'build'
    const both = ride.page === 'loops'
    if (!build && !both && ride.page !== 'drop' && !ride.ready) return this.eye
    const subject: Point = build ? [162, 17, 0] : both ? [(CIRCLE + DROP) / 2, 13, 0] : [58, 16, 0]
    const w = build ? 171 : both ? 65 : 106
    const dist = build ? 295 : both ? 98 : 153,
      az = build ? 0.89 : both ? 0 : 0.92
    const pitch = build ? 0.136 : both ? 0.064 : 0.162
    const span = w / Math.min(1080 / 918, this.w / this.h)
    const photo = new T.PerspectiveCamera((360 / Math.PI) * Math.atan(span / (2 * dist)), this.w / this.h, 0.12, 970)
    photo.layers.mask = this.eye.layers.mask
    photo.position
      .set(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch))
      .multiplyScalar(dist)
      .add(V(...subject))
    photo.lookAt(...subject)
    photo.updateMatrixWorld()
    return photo
  }
  screen(p: Point): Screen {
    const v = V(...p).project(this.eye)
    return { x: ((1 + v.x) * this.w) / 2, y: ((1 - v.y) * this.h) / 2 }
  }
}
