import * as T from 'three'
import { TURN } from './cut'
import type { Journey } from './journey'
import { clodAt, mix, part, shoe, leaveAwning, reachBowl } from './drive'
import { passed, TABLE_X } from './model'

export type Screen = (where: T.Vector3) => T.Vector2
const origin = new T.Vector3()
const y = new T.Vector3(0, 1, 0)
export const turn = (x: number, h: number, z: number) => new T.Vector3(x, h, z).applyAxisAngle(y, TURN)
const vec = (x: number, h: number, z: number) => new T.Vector3(x, h, z)
type SetId = 'site' | 'line' | 'pit' | 'metro'
function pose(
  center: T.Vector3,
  height: number,
  yaw: number,
  pitch: number,
  fov: number,
  x: number,
  y: number,
  room: SetId = 'site',
) {
  return { center, height, yaw, pitch, fov, x, y, room, zoom: 0, inspect: 0, push: 0, above: 0, roof: 0 }
}
export type Shot = ReturnType<typeof pose>

export function blend(a: Shot, b: Shot, t: number): Shot {
  if (t >= 1) return b
  if (t <= 0) return a
  const value = (k: Exclude<keyof Shot, 'center' | 'room'>) => mix(a[k], b[k], t)
  return {
    center: a.center.clone().lerp(b.center, t),
    height: a.height * (b.height / a.height) ** t,
    yaw: value('yaw'),
    pitch: value('pitch'),
    fov: value('fov'),
    x: value('x'),
    y: value('y'),
    above: value('above'),
    zoom: value('zoom'),
    inspect: value('inspect'),
    push: value('push'),
    roof: value('roof'),
    room: t < 0.5 ? a.room : b.room,
  }
}
export type Framing = { view: Shot; under?: Shot; fraction?: number; rise?: boolean }

function incoming(under: Shot, view: Shot, t: number, rise = false): Framing {
  if (t >= 1) return { view }
  if (t <= 0) return { view: under }
  return { view, under, fraction: t, rise }
}

export function connect(a: Shot, b: Shot, t: number): Framing {
  if (t <= 0 || t >= 1) return { view: t >= 1 ? b : a }
  const envelope = 4 * t * (1 - t)
  if (a.room === b.room) {
    const s = blend(a, b, t)
    const far = a.center.distanceTo(b.center)
    if (far > 6 && !a.above && !b.above) s.height += 0.301 * far * envelope
    // Keep the camera inside the running tunnel when following the load.
    return { view: s }
  }
  if ((a.push > 0.99 && b.room === 'line') || (b.push > 0.99 && a.room === 'line')) {
    // The side and face sections coincide at the last ring. Move around
    // its centre, then reveal the same ring with the shield cut farther back.
    const move = blend(a, b, t)
    move.height *= 1 - 0.119 * envelope
    const next = { ...move, room: b.room },
      prior = { ...move, room: a.room }
    return incoming(prior, next, part(t, 0.368, 0.693))
  }
  if ((a.room === 'line' && b.room === 'pit') || (a.room === 'pit' && b.room === 'line')) {
    // Match the completed ring to the receiving portal on the same axis.
    const move = blend(a, b, t)
    move.height *= 1 - 0.135 * envelope
    const first = { ...move, room: a.room, center: a.center }
    const last = { ...move, room: b.room, center: b.center }
    return incoming(first, last, part(t, 0.219, 0.803))
  }
  // A direct chapter selection can span the full length of the tunnel.
  // Hold the original viewpoint on its last live frame while moving in.
  return incoming(a, { ...b, height: b.height * (1 + 0.224 * envelope) }, part(t, 0.055, 0.864))
}

export class Director {
  w = 0
  h = 0
  tall = false
  low = false
  aspect = 1
  height = 16.18
  road = 5.1
  resize(w: number, h: number) {
    this.w = w
    this.h = h
    this.aspect = w / h
    this.tall = this.aspect < 0.9
    this.low = h <= 510 && !this.tall
    this.height = Math.max(this.low ? 18.39 : 16.18, (this.tall ? 12.16 : 18.9) / this.aspect)
    this.road = this.height * (this.tall ? 0.327 : 0.318)
  }
  pull(u: number, displaced: number) {
    const { tall, low, height, aspect, road } = this
    const h0 = (tall ? 0.302 : 0.604) / aspect
    const h = h0 * (height / h0) ** u
    const track = part(h, h0, height)
    const c = vec(TABLE_X * (1 - track), (road + 0.802 - passed(TABLE_X) * displaced) * (1 - track), 0)
    const p = pose(
      c,
      h,
      mix(-0.547, 0, u),
      mix(tall ? 0.347 : 0.305, 0.034, u),
      mix(tall ? 52 : 41, 21, u),
      mix(tall ? 0.476 : 0.692, tall ? 0.769 : low ? 0.738 : 0.762, u),
      mix(tall ? 0.601 : 0.554, tall ? 0.623 : low ? 0.599 : 0.63, u),
    )
    p.above = 1 - u
    return p
  }
  private arrival(t: number, which: 'site' | 'pit' | 'metro') {
    const { tall, aspect } = this
    const shaft = pose(
      origin,
      Math.max(10.47, 9.244 / aspect),
      0.569,
      -0.011 - (tall ? 0.012 : 0.073),
      42,
      tall ? 0.5 : 0.65,
      tall ? 0.555 : 0.476,
      'pit',
    )
    if (which === 'pit') {
      const eye = pose(
        turn(0.151, 0.158, 0.02),
        tall ? 6.432 : 3.041,
        Math.PI * 0.5 + TURN,
        0.008,
        57,
        tall ? 0.5 : 0.625,
        tall ? 0.579 : 0.503,
        'pit',
      )
      return blend(shaft, eye, part(t, 4.098, 5.936))
    }
    if (which === 'metro') {
      const follow = part(t, 7.81, 10.701)
      const slide = part(t, 9.557, 11.814)
      const rise = part(t, 12.487, 13.938)
      // Aim from a point on the service path. A pan must not swing the
      // camera through the passing cars, even at a different aspect ratio.
      const lens = turn(
        -0.523 - 0.797 * (1 - follow),
        -0.083 + 0.298 * follow + 1.363 * rise,
        2.033 * follow - 0.813 * rise,
      )
      const glance = part(t, 10.271, 10.948) * (1 - part(t, 11.214, 12.581))
      const pan = (-0.133 * follow - 0.098 * slide - (tall ? 0.094 : 0.172) * glance) * (1 - rise) - 0.432 * rise
      const pitch = -0.012 + 0.036 * follow - 1.063 * rise
      const yaw = TURN + Math.PI * 0.5 + pan
      const fov = tall ? 82 : 59
      const dist = 5.51
      const target = lens.addScaledVector(
        vec(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)),
        -dist,
      )
      const bore = pose(
        target,
        dist * 2 * Math.tan((fov * Math.PI) / 360),
        yaw,
        pitch,
        fov,
        (tall ? 0.5 : 0.637) - (tall ? 0.021 : 0.108) * slide,
        tall ? 0.594 : 0.501,
        'metro',
      )
      return bore
    }
    const cat = pose(
      vec(TABLE_X - 0.169, this.road + 2.417, -0.877),
      Math.max(tall ? 1.15 : 1.027, 1.151 / aspect),
      -0.27,
      0.128,
      tall ? 47 : 35,
      tall ? 0.515 : 0.64,
      tall ? 0.548 : 0.509,
    )
    cat.above = 0.614
    cat.roof = 1
    if (t <= leaveAwning) {
      const wide = pose(
        vec(TABLE_X - 0.462, this.road - 2.918, 0),
        Math.max(6.516, 5.16 / aspect),
        -0.082,
        0.032,
        37,
        tall ? 0.536 : 0.618,
        tall ? 0.593 : 0.474,
      )
      wide.above = 0.334
      const ascend = part(t, 13.446, 14.712)
      const s = blend(wide, cat, ascend)
      s.center.y += 1.184 * Math.sin(ascend * Math.PI)
      return s
    }
    const down = part(t, leaveAwning, reachBowl)
    const s = blend(cat, this.pull(0, 0), down)
    s.height += 4 * down * (1 - down) * 0.826
    return s
  }
  finale(t: number): Framing {
    if (t < 5.872) return incoming(this.arrival(t, 'pit'), this.arrival(t, 'metro'), part(t, 5.019, 5.872))
    if (t < 13.136) return { view: this.arrival(t, 'metro') }
    if (t < 13.818) return incoming(this.arrival(t, 'metro'), this.arrival(t, 'site'), part(t, 13.136, 13.818), true)
    return { view: this.arrival(t, 'site') }
  }
  // A cross-chapter shortcut from the table to machinery still passes
  // through the wide section. A straight line would run inside the soil.
  streetCrossing(a: Shot, b: Shot, time: number, displaced: number) {
    if (a.room !== 'site' || b.room !== 'site' || a.roof || b.roof || a.above === b.above) return
    const down = a.above > b.above
    const street = down ? a : b,
      near = down ? b : a
    const f = down ? time : 1 - time
    if (near.zoom + near.inspect + near.push === 0) {
      return this.pull(1 - mix(street.above, near.above, part(f, 0, 1)), displaced)
    }
    if (f <= 0.46) return this.pull(1 - street.above * (1 - part(f, 0, 0.46)), displaced)
    return connect(this.pull(1, displaced), near, part(f, 0.46, 1)).view
  }
  at(j: Journey, displaced: number): Shot {
    const { step, time } = j
    const { tall, low, aspect } = this
    if (step === 'street') return this.pull(j.pull ?? 0, displaced)
    if (step === 'balance') return this.pull(1, displaced)
    if (step === 'bite') {
      const target = pose(
        turn(0.04, 0.384, -0.415),
        Math.max(5.87, 4.874 / aspect),
        0.392,
        0.103,
        33,
        tall ? 0.509 : 0.655,
        tall ? 0.56 : low ? 0.451 : 0.471,
      )
      target.zoom = 1
      return blend(this.pull(1, displaced), target, part(time, 0, 1))
    }
    if (step === 'haul') {
      const p = clodAt(time)
      const track = part(time, 5.39, 7.27),
        end = part(time, 8.816, 10.85)
      const x = p.x + 0.227 * track + end * 0.053
      const center = turn(x, p.y - 0.194 * track + 0.127 * end, p.z)
      const h = mix(3.858, 3.276, part(time, 0, 1.72)) + 0.421 * track + 1.731 * end
      const s = pose(
        center,
        Math.max(h, (3.927 + end * 1.32) / aspect),
        TURN + 0.006 + 0.128 * part(time, 1.26, 2.12) - 0.297 * track + 0.332 * end,
        0.119 + 0.078 * track + 0.103 * end,
        33,
        tall ? 0.5 : 0.642,
        tall ? 0.555 : 0.481,
      )
      s.inspect = 1
      return s
    }
    if (step === 'push') {
      const s = pose(
        turn((tall ? -4.267 : -5.156) + 0.084 * time, 0, 0),
        tall ? Math.max(17.367, 8.192 / aspect) : Math.max(low ? 10.67 : 9.34, 17.46 / aspect),
        TURN + 0.143,
        0.046,
        28,
        tall ? 0.501 : 0.593,
        tall ? 0.572 : low ? 0.452 : 0.461,
      )
      s.push = 1
      return s
    }
    if (step === 'line') {
      const key = part(time, 4.515, 5.028) * (1 - part(time, 6, 6.629))
      const scan = part(time, 6.034, 6.298)
      // Leave space to grab the key below the shell header, especially
      // in landscape where even transparent parts of the header catch taps.
      const y = tall ? 0.543 : low ? 0.476 : 0.459
      const clearance = 3.386 / Math.max(0.187, y - 79 / this.h)
      const height = Math.max(low ? 12.25 : 10.01, 8.845 / aspect, clearance)
      return pose(
        turn(shoe + 0.668, 0.126 * key, 0),
        height * (1 - 0.026 * key - 0.111 * scan),
        TURN + Math.PI * 0.5 - 0.346 - 0.362 * key + 0.263 * scan,
        0.061 - 0.147 * key - 0.046 * scan,
        34,
        tall ? 0.5 : 0.629,
        y,
        'line',
      )
    }
    return this.finale(time).view
  }
  apply(cam: T.PerspectiveCamera, p: Shot) {
    cam.fov = p.fov
    const r = (p.height * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
    cam.position
      .set(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch))
      .multiplyScalar(r)
      .add(p.center)
    cam.lookAt(p.center)
    if (this.tall && p.push) cam.rotateZ(-Math.PI * 0.5 * p.push)
    cam.setViewOffset(this.w, this.h, this.w * (0.5 - p.x), this.h * (0.5 - p.y), this.w, this.h)
    cam.updateMatrixWorld()
  }
  screen(cam: T.PerspectiveCamera): Screen {
    return (v: T.Vector3) => {
      const p = v.clone().project(cam)
      return new T.Vector2((1 + p.x) * this.w * 0.5, (1 - p.y) * this.h * 0.5)
    }
  }
}
