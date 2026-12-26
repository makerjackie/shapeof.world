import * as THREE from 'three'
import { AISLES, BACK, BAYS, GATE, REAR, REGISTERS, STOCK_Z, TILL_Z, clamp, mix, smooth } from './model'
import { FRUIT } from './fixtures'
import { tracedPoint } from './trail'
import { type Orbit, type MarketSession } from './tour'

export type Lens = Orbit & { fov: number; xBias: number; yBias: number; blur: number }
const PI = Math.PI
const shot = (
  x: number,
  y: number,
  z: number,
  radius: number,
  yaw: number,
  pitch: number,
  fov = 38,
  xBias = 0.12,
  yBias = 0,
  blur = 0,
): Lens => ({ x, y, z, radius, yaw, pitch, fov, xBias, yBias, blur })
const dir = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export function blend(a: Lens, b: Lens, k: number): Lens {
  return {
    x: mix(a.x, b.x, k),
    y: mix(a.y, b.y, k),
    z: mix(a.z, b.z, k),
    radius: mix(a.radius, b.radius, k),
    yaw: dir(a.yaw, b.yaw, k),
    pitch: mix(a.pitch, b.pitch, k),
    fov: mix(a.fov, b.fov, k),
    xBias: mix(a.xBias, b.xBias, k),
    yBias: mix(a.yBias, b.yBias, k),
    blur: mix(a.blur, b.blur, k),
  }
}

/** An open-loop hand dolly. The camera follows the printed label, not the
 * empty space it leaves behind. Local press, lift, pull and turn are separate. */
export function handledMilk(v: MarketSession, seconds: number) {
  const u = v.shot === 'rewind' ? 1 - smooth(v.u / 0.135) : v.u
  const pull = smooth((u - 0.26) / 0.51),
    lift = smooth((u - 0.37) / 0.34)
  const drift = Math.sin(seconds * 1.4) * 0.0026 * pull
  return {
    x: v.shelfX + pull * 0.034,
    y: 1.05 + lift * 0.043 + 0.012 * Math.sin(pull * PI) + drift,
    z: BACK + 0.405 + pull * 0.371,
    pitch: -0.023 * lift + 0.024 * Math.sin(pull * PI),
    yaw: 0.043 * lift + Math.sin(pull * PI) * 0.162 + drift * 3,
    roll: -0.057 * lift + 0.019 * Math.sin(pull * PI),
  }
}

/** The stocking trolley follows the real aisle centreline before turning to
 * face the display. Distances in the business model refer to the worker. */
export function truckPose(u: number, bay: number) {
  const x = BAYS[bay]
  const d = x - GATE + 4.79
  const s = clamp((u - 0.065) / 0.727) * d
  const turn = smooth((s - 3.8) / 1.92)
  const park = smooth((u - 0.708) / 0.113)
  // A soft quarter-turn without passing through the door jamb.
  const corner = clamp((s - 3.94) / 1.7)
  const dx = s < 3.94 ? 0 : s > 5.64 ? s - 4.79 : 0.85 * corner * corner
  const dz = s < 3.94 ? s : s > 5.64 ? 4.79 : 3.94 + 0.85 * (2 * corner - corner * corner)
  return {
    x: GATE + dx - 0.94 * turn,
    z: -9.55 + dz + 0.35 * park,
    yaw: (PI / 2) * turn,
    walk: s > 0.03 && s < d - 0.04 ? 1 : 0,
    phase: s * 5.16,
    reach: Math.sin(park * PI),
    load: 1 - smooth((u - 0.815) / 0.173),
  }
}

export function director(
  v: MarketSession,
  w: number,
  h: number,
  cut: number,
  seconds: number,
  guest?: { x: number; z: number; yaw: number },
  cart?: { x: number; z: number; yaw: number },
): Lens {
  const u = v.u,
    x = v.shelfX
  const aspect = Math.max(0.28, w / h)
  const phone = h > w * 1.1,
    compact = h < 510 && w > h
  const fit = (base: number, minAspect = 1.52) => base * Math.max(1, minAspect / aspect)
  const bias = phone ? 0 : compact ? 0.18 : 0.13
  const high = phone ? -0.09 : 0
  const peek = phone ? -0.037 : 0
  const full = () =>
    phone
      ? shot(-0.94, 0.8, 0.12, fit(43.7, 1.342), 0.313, 1.013, 37, 0, 0.013)
      : shot(-1.6, 0.8, 0.3, fit(compact ? 49 : 53, 1.42), 0.316, 0.764, 37, bias, 0.059)
  let c: Lens
  switch (v.shot) {
    case 'take':
    case 'rewind': {
      const milk = handledMilk(v, seconds)
      const hand = v.shot === 'rewind' ? 1 - smooth(u / 0.135) : u
      const f = smooth((hand - 0.19) / 0.69)
      const framing = phone ? Math.max(0.605, 0.294 / aspect) : compact ? 0.68 : 0.656
      c = shot(
        milk.x,
        milk.y + 0.123,
        milk.z,
        framing + (0.089 - 0.124 * f),
        0.46 - 0.169 * f,
        0.11 + 0.031 * f,
        phone ? 41 : 36,
        phone ? 0.028 : compact ? 0.34 : 0.313,
        phone ? -0.118 : -0.034,
        1,
      )
      if (v.shot === 'rewind') {
        // Stay close enough to read the carton on tall phones. Ease towards
        // the next bend before it reaches the centre of the frame.
        const ahead = tracedPoint(Math.min(1, u + 0.014))
        const overview = shot(
          mix(-1.36, ahead.x, phone ? 0.925 : 0.575),
          0.91,
          mix(-7.31, ahead.z, phone ? 0.78 : 0.522),
          phone ? fit(10.58, 1.022) : fit(17.65, 1.295),
          0.153 - 0.361 * u,
          0.825 + 0.165 * u,
          40,
          phone ? 0.014 : 0.073,
          phone ? 0.014 : 0.007,
          0.087,
        )
        c = blend(c, overview, smooth((u - 0.073) / 0.173))
      }
      break
    }
    case 'dock': {
      const wide = shot(-12.17, 1.23, -9.4, fit(11.69, 1.36), -0.53, 0.91, 41, bias + 0.042, peek)
      const table = shot(-9.44, 1.17, -10.87, fit(3.07, 1.15), -0.32, 0.493, 42, bias, peek, 0.47)
      c = blend(wide, table, smooth((u - 0.42) / 0.44))
      break
    }
    case 'cold': {
      const closed = shot(-0.77, 2.44, -9.3, fit(11.07, 1.26), -0.388, 0.763, 41, bias, high)
      const exposed = shot(-0.2, 1.19, -10.64, fit(6.35, 1.304), -0.445 + 0.09 * u, 0.48, 40, bias, high, 0.245)
      c = blend(closed, exposed, smooth((cut - 0.08) / 0.92))
      break
    }
    case 'restock': {
      const p = truckPose(u, v.day.plan.bay)
      const k = smooth((u - 0.1) / 0.245)
      const tracking = shot(
        p.x + 0.74 * k,
        1.01,
        p.z + 0.63 * (1 - k),
        fit(5.32, 1.2),
        -0.092 - 0.18 * k,
        0.905 - 0.561 * k,
        41,
        bias,
        high,
        0.34 * k,
      )
      const end = shot(x, 1.157, BACK + 0.429, fit(1.43, 1.16), -0.339, 0.22, 41, bias, high, 0.89)
      c = blend(tracking, end, smooth((u - 0.72) / 0.25))
      break
    }
    case 'store':
      c = full()
      break
    case 'gap': {
      c = shot(x, 1.143, BACK + 0.388, fit(1.56, 1.09), -0.35, 0.211, 39, bias + 0.05, peek, 0.72)
      if (v.draggingTime) {
        const arrival = v.gapArrival!.arrive
        const d = clamp((arrival - v.t) / 88)
        c = blend(c, shot(3.4, 1.03, -6.24, fit(16, 1.546), -0.026, 0.831, 42, bias, high), smooth(d / 0.18))
      }
      break
    }
    case 'layout':
      c = shot(3.55, 0.52, -5.39, fit(21.38, 1.476), 0.024, 1.16, 37, 0.042, phone ? 0.086 : -0.052)
      break
    case 'supply':
      c = shot(4.34, 0.98, -6.86, fit(18.95, 1.51), -0.045, 0.944, 39, 0.05, -0.016)
      break
    case 'queue':
      c = shot(-2.02, 0.9, 6.14, fit(18.25, 1.487), 0.19, 0.967, 39, 0.048, phone ? 0.087 : 0.01)
      break
    case 'day':
      c =
        phone && h < 691
          ? shot(-0.46, 0.65, 1.01, fit(52.6, 1.295), -0.179, 0.783, 37, 0, 0.213)
          : shot(0.23, 0.65, 1.01, fit(47, 1.286), -0.211, 0.842, 37, phone ? 0 : -0.064, phone ? 0.13 : 0.081)
      break
    case 'result':
      c = shot(-1.7, 0.78, 1.25, fit(46, 1.45), -0.39, 0.719, 36, phone ? 0 : -0.205, phone ? 0.281 : 0.012)
      break
  }
  if (v.detail) {
    const bias = phone ? 0 : -0.145,
      vertical = phone ? 0.174 : 0.008
    switch (v.detail) {
      case 'milk':
        c = shot(x, 1.16, BACK + 0.42, fit(0.99, 0.96), 0.444, 0.126, 38, bias, vertical, 0.92)
        break
      case 'bread':
        c = shot(-9.34, 1.22, -6.12, fit(4.7, 1.19), 0.401, 0.385, 41, bias, vertical, 0.35)
        break
      case 'produce': {
        const [fx, fz] = FRUIT[v.section]
        c = shot(fx, 0.88, fz + 0.12, fit(4.72, 0.85), -0.426, 0.591, 40, bias, vertical, 0.38)
        break
      }
      case 'goods': {
        const rear = BAYS.filter((n) => n !== x)
        const i = v.section
        c =
          i < AISLES.length
            ? shot(AISLES[i], 1.04, 0.36, fit(4.65, 0.94), 0.51, 0.336, 41, bias, vertical, 0.39)
            : shot(rear[i - AISLES.length], 1.08, BACK + 0.1, fit(4.59, 0.97), -0.27, 0.328, 41, bias, vertical, 0.32)
        break
      }
      case 'delivery':
        c = shot(-9.38, 1.32, -10.94, fit(2.59, 1.18), -0.42, 0.41, 41, bias, vertical, 0.47)
        break
      case 'cooler':
        // The first slot of each lot remains filled until its last carton.
        // The shelf label stays in place even when the lot is absent.
        c =
          v.section === 0
            ? shot(-0.42, 1.292, -10.55, fit(6.19, 1.24), -0.39, 0.463, 39, bias, vertical, 0.33)
            : shot(
                v.section === 1 ? -1.711 : -0.148,
                v.section === 1 ? 0.344 : 1.341,
                -10.888,
                fit(0.787, 1.28),
                v.section === 1 ? 0.271 : -0.232,
                0.228,
                37,
                compact ? -0.421 : bias,
                phone ? 0.231 : vertical,
                0.46,
              )
        break
      case 'cart':
        c = cart
          ? shot(
              cart.x + Math.sin(cart.yaw) * 0.66,
              0.93,
              cart.z + Math.cos(cart.yaw) * 0.66,
              fit(5.15, 1.17),
              -0.24,
              0.562,
              40,
              bias,
              vertical,
              0.24,
            )
          : shot(GATE, 0.91, -6.653, fit(6.32, 1.24), 0.17, 0.604, 40, bias, vertical)
        break
      case 'checkout':
        c = shot(REGISTERS[v.section] + 0.94, 1.023, 7.832, fit(6.858, 1.174), -0.47, 0.568, 39, bias, vertical, 0.2)
        break
      case 'guest': {
        if (!guest) {
          c = full()
          break
        }
        const shortPhone = phone && h < 695 && (v.shot === 'day' || v.shot === 'result')
        c = shot(
          guest.x,
          0.994,
          guest.z,
          fit(5.2, 0.965),
          0.55,
          0.657,
          40,
          compact ? -0.382 : bias,
          shortPhone ? 0.322 : vertical,
          0.232,
        )
        // Move to the shopper's side on approaching the till. This keeps the
        // lane number clear of the trolley and reveals the people ahead.
        const visit = v.day.visits[v.guest]
        if (visit && visit.lane >= 0) {
          const weight = smooth((v.t - visit.join + 9) / 9) * (1 - smooth((v.t - visit.paid) / 6))
          const lineDepth = clamp((TILL_Z - guest.z) / 3.99)
          const side = shot(
            guest.x + 0.134,
            1.017,
            guest.z + 0.31 + lineDepth * 1.02,
            fit((5.66 + 1.44 * lineDepth) * (compact ? 1.096 : 1), 1.04),
            -0.94,
            0.769,
            40,
            phone ? -0.03 : compact ? (w < 720 ? -0.478 : -0.385) : -0.273,
            shortPhone ? 0.413 : phone ? 0.298 : compact ? 0.093 : 0.041,
            0.17,
          )
          c = blend(c, side, weight)
        }
        break
      }
    }
  }
  if (v.orbit) c = { ...c, ...v.orbit, xBias: 0, yBias: 0, blur: 0 }
  return c
}

export function placeCamera(cam: THREE.PerspectiveCamera, c: Lens, aspect: number) {
  cam.aspect = aspect
  cam.fov = c.fov
  // A longer near distance on wide shots avoids stitching between thin
  // shelf labels and the surfaces a millimetre behind them.
  cam.near = clamp(c.radius * 0.032, 0.008, 0.78)
  cam.far = Math.max(95, c.radius + 62)
  const span = c.radius * Math.cos(c.pitch)
  cam.position.set(
    c.x + span * Math.sin(c.yaw),
    Math.max(0.18, c.y + c.radius * Math.sin(c.pitch)),
    c.z + span * Math.cos(c.yaw),
  )
  cam.lookAt(c.x, c.y, c.z)
  cam.updateProjectionMatrix()
  cam.projectionMatrix.elements[8] = -c.xBias
  cam.projectionMatrix.elements[9] = -c.yBias
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.updateMatrixWorld()
}

export class Rig {
  private key = -1
  private from: Lens | null = null
  private dt = 0
  private duration = 0
  current: Lens | null = null
  update(
    v: MarketSession,
    w: number,
    h: number,
    cut: number,
    seconds: number,
    elapsed: number,
    still: boolean,
    guest?: { x: number; z: number; yaw: number },
    cart?: { x: number; z: number; yaw: number },
  ) {
    const next = director(v, w, h, cut, seconds, guest, cart)
    if (this.key !== v.poseKey) {
      this.key = v.poseKey
      this.from = this.current
      this.dt = 0
      this.duration = this.from
        ? clamp(0.74 + 0.034 * Math.hypot(this.from.x - next.x, this.from.z - next.z), 0.79, 1.62)
        : 0
    }
    this.dt += elapsed
    if (!this.from || still || v.orbit || this.dt >= this.duration) {
      this.from = null
      this.current = next
      return next
    }
    const k = smooth(this.dt / this.duration)
    const c = blend(this.from, next, k)
    // Rise over shelves when moving between distant close-ups. The track
    // stays continuous if a new step is selected mid-flight.
    const travel = Math.hypot(this.from.x - next.x, this.from.z - next.z)
    const rise = Math.sin(k * PI) * clamp((travel - 3) / 13)
    c.pitch += rise * clamp(0.83 - c.pitch, 0, 0.49)
    c.radius += rise * clamp(15 - c.radius, 0, 12)
    if (next.radius < 2 || this.from.radius < 2) c.blur *= 1 - rise
    this.current = c
    return c
  }
  get moving() {
    return !!this.from
  }
}

export const rearHitZ = REAR - 0.6
export const parkingZ = STOCK_Z
