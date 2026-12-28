/**
 * All lengths use Earth equatorial radii except the comparison, where 1 AU
 * spans ten scene units. The camera works relative to its target to retain
 * precision at the distance of Neptune. Only the final projection uses floats.
 */
import { Euler, Quaternion, Vector3 } from 'three'
import { BODIES, BODY_IDS, moonsOf, PLANET_IDS, SUN_AU, type BodyId, type PlanetId } from './bodies'
import { longSpan } from './elements'
import { DESTINATIONS, type Flight } from './flight'
import { arrival, retreat } from './gap'
import { isLow, isTall, uprightIn, type Frame } from './frame'
import { AU, dayAt, EARTH_MOON_KM, moonDistance, placeOf, ROW, rowPlaces, spareRoom, spanFor, UNIT_KM, type Centre } from './model'
import { MARKER_SCALE, signalFrame, type freshSignal } from './signal'
import { hasMoons, moonPlane, moonPoint, outerDistance, revolution, TRACKS } from './satellites'

export type RealStep = 'apart' | 'signal' | 'row' | 'fly'
export type View =
  | { mode: 'family' }
  | { mode: 'visit'; body: BodyId; more: boolean; orbit: boolean }
  | { mode: 'real'; step: RealStep }
  | { mode: 'time'; centre: Centre }
export const keyOf = (v: View) => v.mode === 'visit' ? (v.orbit ? 'orbit-' : '') + v.body : v.mode === 'real' ? v.step : v.mode === 'time' ? 'near-' + v.centre : v.mode

/** The worlds stand side by side between the Earth and the Moon. */
export const inRow = (v: View) => (v.mode === 'real' && v.step === 'row') || (v.mode === 'visit' && v.orbit && v.body === 'earth')

export type Slot = { on: boolean; p: Vector3; r: number; q: Quaternion; sun: Vector3 }
export type Slots = Record<BodyId, Slot>
export const makeSlots = () => Object.fromEntries(BODY_IDS.map(id => [id, { on: false, p: new Vector3(), r: 1, q: new Quaternion(), sun: new Vector3(1, 0, 0) }])) as Slots
export type Camera = {
  target: Vector3
  /** Zero means look around from a fixed point. */
  away: number
  yaw: number; pitch: number
  limits: { yaw: number; pitch: readonly [number, number]; zoom: readonly [number, number] }
  room: { x: number; y: number }
}
export type Shape = 'wide' | 'tall' | 'low'
export const shapeOf = (width: number, height: number): Shape => isLow(width, height) ? 'low' : isTall(width, height) ? 'tall' : 'wide'
export const FOV = 36
export const HALF = Math.tan(FOV / 2 * Math.PI / 180)

type Pair = readonly [number, number]
type Place = readonly [number, number, number]
// Centres on one plane, in Earth radii. The positions alone are composed.
const PORTRAIT: Record<'wide' | 'tall', Record<PlanetId | 'moon', Pair>> = {
  wide: {
    mercury: [20.3, 10], venus: [20.3, 2], earth: [20.3, -6.2], moon: [22.1, -5.2], mars: [20.3, 18.1],
    jupiter: [4.4, 11], saturn: [-2, -11.3], uranus: [-13, 14.2], neptune: [-23, 15.4],
  },
  tall: {
    mercury: [18.3, 18.1], venus: [18.3, 7.9], earth: [18.3, -2.3], moon: [20.1, -1.3], mars: [18.3, -12.5],
    jupiter: [0, 9.2], saturn: [-2.3, -13.1], uranus: [-19, 17.4], neptune: [-19, 6.3],
  },
}
// In a clean phone portrait the controls no longer occupy either end.
// Spread the same coplanar globes vertically so the rings have breathing room.
const PHONE: Record<PlanetId | 'moon', Pair> = {
  mercury: [15.5, 18], venus: [15.5, 9], earth: [15.5, .2], moon: [17.3, 1.2], mars: [15.5, -9.1],
  jupiter: [0, 13.8], saturn: [-.8, -14.2], uranus: [-15.6, 9.3], neptune: [-14.1, 26.8],
}
const PORTRAIT_SUN = new Vector3(.86, .23, .44).normalize()
export const TOUR_SUN = new Vector3(.86, .14, .51).normalize()
const SATURN_SUN = new Vector3(.76, -.14, .64).normalize()
const JUPITER_SUN = new Vector3(.8, 0, .6)
const ROW_SUN = new Vector3(.39, .32, .866).normalize()
const Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), euler = new Euler()
const v = new Vector3(), w = new Vector3(), pose = new Quaternion()
const lean = (q: Quaternion, id: BodyId) => q.setFromAxisAngle(Z, -BODIES[id].tilt * Math.PI / 180)
export const sizeOf = (id: BodyId) => BODIES[id].km / UNIT_KM
export const lookFrom = (out: Quaternion, yaw: number, pitch: number) => out.setFromEuler(euler.set(-pitch, yaw, 0, 'YXZ'))

/** Second look: yaw, pitch, relative distance. */
const SECOND: Partial<Record<BodyId, readonly [number, number, number]>> = {
  mercury: [-.82, .22, .76], earth: [-2.15, 1.12, .89], mars: [-.29, .25, .59],
  saturn: [-1.42, -.23, 1.025], uranus: [.96, .08, 1], neptune: [.44, -.49, .64],
  moon: [-.71, .03, .73], jupiter: [.28, .05, .72], enceladus: [-1.42, -.11, 1.38],
  // Almost opposite TOUR_SUN. The camera sees the Sun eclipsed through Titan’s haze.
  titan: [-2.055, -.137, 1.14],
}
const PITCH: Partial<Record<BodyId, number>> = { saturn: .19, uranus: .24, earth: .24, sun: .08, jupiter: .07, mars: .1, enceladus: -.55, triton: -.27, pluto: .25 }

/** State that the animation reads through a ref instead of a React render per frame. */
export type Live = {
  signal: ReturnType<typeof freshSignal>
  spread: number; row: number; at: number; orbit: number; elapsed: number
  today: number; eye: Vector3; pose: { yaw: number; pitch: number; zoom: number }; restore: { yaw: number; pitch: number; zoom: number } | null
}
const range = (yaw: number, pitch: Pair, zoom: Pair) => ({ yaw, pitch, zoom })
/** Pixels to an Earth radius when the whole way to the Moon has to fit. */
const rowScale = (w: number, h: number, upright: boolean) => upright ? Math.min(h / 70, w / 49) : Math.min(w / 70, h / 49)
export function arrange(slots: Slots, view: View, live: Live, frame: Frame, height: number, flight: Flight): Camera {
  for (const id of BODY_IDS) slots[id].on = false
  const put = (id: BodyId, p: Vector3 | Place, r = sizeOf(id), sun: Vector3 = TOUR_SUN) => {
    const s = slots[id]
    s.on = true; s.r = r; s.sun.copy(sun); lean(s.q, id)
    if (p instanceof Vector3) s.p.copy(p); else s.p.set(...p)
    return s
  }
  const upright = uprightIn(frame), { w: width, h } = frame, focal = height / (2 * HALF)
  const room = { x: frame.x, y: frame.y }
  const camera = (away: number, pitch: number, limits: Camera['limits'], target = new Vector3(), yaw = 0) => ({ target, away, yaw, pitch, limits, room })
  if (view.mode === 'family' || (view.mode === 'real' && view.step === 'apart')) {
    const narrow = width <= height * .75 && width < 460
    const tall = width / h < (narrow ? 1.4 : .98)
    const phone = frame.clean && h > width * 1.52
    const places = phone ? PHONE : PORTRAIT[tall ? 'tall' : 'wide'], stretch = view.mode === 'real' ? live.spread : 0
    const scale = Math.min(width / (phone ? 49 : tall ? 56 : 61), h / (phone ? 75 : tall ? 57 : 55)), d = focal / scale
    const sunR = sizeOf('sun')
    // Exact angular tangent. Keep the Sun's edge in the frame even on very wide displays.
    const rim = (width * (tall ? .45 : .433)) / focal
    const sun = put('sun', [rim * d + sunR * Math.sqrt(1 + rim * rim), phone ? 15 : tall ? 28 : 7, -d], sunR, PORTRAIT_SUN)
    for (const id of [...PLANET_IDS, 'moon'] as const) {
      const [x, y] = places[id], s = put(id, [x, y, -d], sizeOf(id), PORTRAIT_SUN)
      if (id === 'saturn') s.q.premultiply(pose.setFromAxisAngle(Y, .25)).premultiply(pose.setFromAxisAngle(X, .18))
    }
    if (stretch > 0) {
      const home = slots.earth.p
      for (const id of ['sun', ...PLANET_IDS] as const) {
        if (id === 'earth') continue
        // Preserve the ray, but hit exactly the desired distance from Earth's centre at the endpoint.
        const point = id === 'sun' ? sun.p : slots[id].p
        const far = flight.at[id].distanceTo(flight.at.earth), along = v.copy(point).normalize().dot(home)
        const target = along + Math.sqrt(far * far - home.lengthSq() + along * along)
        point.multiplyScalar((target / point.length()) ** stretch)
      }
      const moon = slots.moon.p
      v.copy(moon).sub(home)
      const near = v.length(), far = EARTH_MOON_KM / UNIT_KM
      moon.copy(home).add(v.normalize().lerp(w.set(-.43, .025, -.9).normalize(), stretch).normalize().multiplyScalar(near * (far / near) ** stretch))
    }
    if (view.mode === 'real') return camera(0, 0, range(.72, [-.48, .48], [.48, 1.7]))
    return camera(d, 0, range(.5, [-.3, .4], [.55, 1.55]), new Vector3(0, 0, -d))
  }
  if (view.mode === 'visit') {
    const { body } = view, r = sizeOf(body), parent = BODIES[body].parent, light = body === 'jupiter' ? JUPITER_SUN : body === 'saturn' ? SATURN_SUN : TOUR_SUN
    if (view.orbit && body === 'earth') {
      const distance = EARTH_MOON_KM / UNIT_KM, places = rowPlaces(), k = retreat(live.orbit)
      const spot = (along: number, side = 0): Place => upright ? [side, -along, 0] : [along, side, 0]
      const scale = rowScale(width, h, upright), far = focal / scale
      // Begin where the visit to the Earth left the camera.
      const near = Math.hypot(1, focal / Math.min(width * .427, h * (frame.clean ? .395 : .414)))
      const away = near * (far / near) ** k
      put('earth', [0, 0, 0], undefined, ROW_SUN)
      put('moon', spot(distance), undefined, ROW_SUN)
      ROW.forEach((id, i) => {
        const t = arrival(live.orbit, i)
        if (t <= 0) return
        // They come from beyond the edge of the screen, from both sides in turn.
        const outside = (upright ? width * .62 : height * .60) / scale + sizeOf(id) * 1.3
        const s = put(id, spot(places[id] / UNIT_KM, (i % 2 ? -1 : 1) * outside * (1 - t)), undefined, ROW_SUN)
        s.q.setFromAxisAngle(Z, (upright !== (id === 'saturn')) ? -Math.PI / 2 : 0)
      })
      // The Earth slides towards its end of the picture as the camera backs away.
      return camera(away, .24 + ((upright ? .06 : .025) - .24) * k, range(1.15, [-1.15, 1.15], [.29, 1.8]), new Vector3(...spot(distance / 2 * k * away / far)), (upright ? .02 : -.065) * k)
    }
    const self = put(body, [0, 0, 0], r, light)
    if (body === 'pluto') self.q.setFromAxisAngle(Z, -.3)
    if (view.orbit && hasMoons(body)) {
      for (const id of moonsOf(body)) {
        const track = TRACKS[id]
        const moon = put(id, moonPoint(v, id, live.orbit * revolution(body)), sizeOf(id) * track.marker, light)
        // A synchronous satellite spins about the orbit normal, including retrograde Triton.
        moonPlane(moon.q, id)
      }
      const fit = Math.min(width * .42, h * .47)
      const distance = outerDistance(body) * Math.hypot(1, focal / fit)
      return camera(distance, body === 'saturn' ? .92 : body === 'neptune' ? 1.28 : .80, range(Infinity, [-1.56, 1.56], [.24, 2]))
    }
    const pitch = PITCH[body] ?? .14, second = view.more ? SECOND[body] : undefined
    if (parent) {
      // Keep the correct angular size of the parent in a composed view of the moon.
      const offset = Math.min(.46, Math.max(.08, width * .39 / focal)), lift = Math.min(.25, h * .27 / focal)
      v.set(offset, body === 'titan' ? lift * 1.33 : lift, -1).normalize().multiplyScalar(BODIES[body].away! / UNIT_KM).applyAxisAngle(X, -pitch)
      put(parent, v)
    }
    if (body === 'enceladus' && view.more) room.y -= h * .096 / height
    if (body === 'sun' && view.more) put('earth', [-1.105 * r, .06 * r, 0], undefined, TOUR_SUN)
    const host = parent ?? body
    if (host !== 'sun') put('sun', v.copy(light).multiplyScalar(SUN_AU[host as keyof typeof SUN_AU] * AU))
    const ring = body === 'saturn' ? 2.42 : body === 'uranus' ? 2.05 : 1
    const fit = body === 'saturn' ? Math.min(width * .45 / ring, h * .41 / 1.55) : body === 'uranus'
      ? Math.min(width * .43 / 1.35, h * .44 / ring)
      : Math.min(width * .427, h * (frame.clean ? .395 : .414))
    const away = r * Math.hypot(1, focal / fit)
    const distance = Math.max(away * (second?.[2] ?? 1), r * 1.65)
    return camera(distance, second?.[1] ?? pitch, range(Infinity, [-1.56, 1.56], [Math.max(.24, r * (ring > 1 ? ring + .08 : 1.22) / distance), 3.2]), new Vector3(), second?.[0] ?? (body === 'uranus' ? .22 : 0))
  }
  if (view.mode === 'real' && view.step === 'signal') {
    const ruler = signalFrame(width, h, focal, sizeOf('moon')), distance = EARTH_MOON_KM / UNIT_KM
    const scale = live.signal.large ? MARKER_SCALE : 1
    put('earth', [0, 0, 0], scale)
    put('moon', [ruler.x * distance, ruler.y * distance, 0], sizeOf('moon') * scale)
    return camera(focal / ruler.pixels, 0, range(0, [0, 0], [1, 1]), new Vector3(ruler.cx, ruler.cy, 0))
  }
  if (view.mode === 'real' && view.step === 'row') {
    const light = ROW_SUN, km = moonDistance(live.row)
    const places = rowPlaces(km), distance = km / UNIT_KM, shortage = Math.max(0, -spareRoom(km)) / UNIT_KM
    const spot = (along: number, side = 0): Place => upright ? [side, -along, 0] : [along, side, 0]
    for (const id of PLANET_IDS) {
      const s = put(id, spot(places[id] / UNIT_KM), undefined, light)
      // All equators lie along the row, except Saturn. Count no other ring systems.
      s.q.setFromAxisAngle(Z, (upright !== (id === 'saturn')) ? -Math.PI / 2 : 0)
    }
    // At perigee, shift the Moon sideways along an arc rather than letting solids intersect.
    const last = sizeOf('neptune') + sizeOf('moon')
    const side = Math.sqrt(Math.max(0, 2 * last * shortage - shortage * shortage)) * 1.12
    put('moon', spot(Math.sqrt(distance * distance - side * side), side), undefined, light)
    const half = distance * .5
    return camera(focal / rowScale(width, h, upright), upright ? .06 : .025, range(1.15, [-1.15, 1.15], [.29, 1.8]), new Vector3(...spot(half)), upright ? .02 : -.065)
  }
  if (view.mode === 'real') {
    for (const id of DESTINATIONS) {
      const position = flight.at[id]
      put(id, position, undefined, id === 'sun' ? TOUR_SUN : w.copy(position).normalize().negate())
    }
    return camera(0, 0, range(Infinity, [-1.56, 1.56], [.25, 1.55]), live.eye)
  }
  const { centre } = view, days = dayAt(centre, live.today, live.at), long = longSpan(live.today, spanFor(centre))
  const reach = { earth: 1.76, mars: 1.76, jupiter: 10.6, neptune: 31.2 }[centre] * 10
  const away = reach * Math.hypot(1, focal / Math.min(width * .44, h * .49))
  // Leave the gold connector visible between Earth and Venus even near conjunction.
  const markerFraction = centre === 'earth' || centre === 'mars' ? .0205 : .027
  const mark = away * Math.min(.0102, Math.min(width, h) * markerFraction / focal)
  put('sun', [0, 0, 0], mark * 1.27)
  for (const id of PLANET_IDS) {
    const order = PLANET_IDS.indexOf(id)
    if (order >= (centre === 'jupiter' ? 6 : centre === 'neptune' ? 8 : 4)) continue
    const crowd = (centre === 'neptune' && order < 5) || (centre === 'jupiter' && order < 4)
    v.set(...placeOf(id, days, long)).multiplyScalar(10)
    put(id, v, mark * (crowd ? .29 : id === centre ? 1.2 : id === 'mercury' ? .8 : 1), w.copy(v).normalize().negate())
  }
  return camera(away, 1.07, range(Infinity, [.12, 1.56], [.14, 2.2]))
}

export function named(view: View): readonly BodyId[] {
  if (view.mode === 'family') return PLANET_IDS
  if (view.mode === 'visit' && view.body === 'sun' && view.more) return ['earth']
  if (inRow(view)) return ['earth', ...ROW, 'moon']
  if (view.mode === 'visit') return view.orbit ? [view.body, ...moonsOf(view.body)] : BODIES[view.body].parent ? [BODIES[view.body].parent!] : []
  if (view.mode === 'time') return ['sun', ...PLANET_IDS]
  if (view.step === 'signal') return ['earth', 'moon']
  return DESTINATIONS
}
