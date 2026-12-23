/**
 * Where everything stands in each mode, and where the camera is. Lengths are in
 * Earth radii, except in the orbits view, where one AU is ten units.
 */
import { Euler, Quaternion, Vector3 } from 'three'
import { BODIES, BODY_IDS, moonsOf, PLANET_IDS, SUN_AU, type BodyId, type PlanetId } from './bodies'
import { AU, CENTRES, EARTH_MOON_KM, placeOf, rowPlaces, UNIT_KM, type Centre } from './model'

export type RealStep = 'apart' | 'row' | 'fly'
export type View =
  | { mode: 'family' }
  | { mode: 'visit'; body: BodyId; more: boolean }
  | { mode: 'real'; step: RealStep }
  | { mode: 'time'; centre: Centre }
export const keyOf = (v: View) => v.mode === 'visit' ? `visit ${v.body}` : v.mode === 'real' ? `real ${v.step}` : v.mode === 'time' ? `time ${v.centre}` : v.mode

export type Slot = { on: boolean; p: Vector3; r: number; q: Quaternion; sun: Vector3 }
export type Slots = Record<BodyId, Slot>
export const makeSlots = () => Object.fromEntries(BODY_IDS.map(id => [id, { on: false, p: new Vector3(), r: 1, q: new Quaternion(), sun: new Vector3(1, 0, 0) }])) as Slots

export type Camera = {
  target: Vector3
  /** Distance from the target; 0 means the camera only looks about from one spot. */
  away: number
  yaw: number; pitch: number
  limits: { yaw: number; pitch: readonly [number, number]; zoom: readonly [number, number] }
  /** Centre of the free part of the screen, as shares of its width and height. */
  room: { x: number; y: number }
}
export type Shape = 'wide' | 'tall' | 'low'
export const shapeOf = (width: number, height: number): Shape => width <= 720 || width / height < .9 ? 'tall' : height <= 510 ? 'low' : 'wide'
export const FOV = 36
const HALF = Math.tan(FOV / 2 * Math.PI / 180)

/** The family portrait: real sizes, made-up places, all about equally far from the camera so that sizes can be compared. */
type Place = readonly [number, number, number]
const PORTRAIT: Record<'wide' | 'tall', Record<'sun' | PlanetId | 'moon', Place>> = {
  wide: {
    sun: [160, 4, -96], mercury: [35.5, 11.6, -92], venus: [34.2, 2, -92], earth: [33.9, -9.3, -92], moon: [36.2, -8, -92], mars: [29.9, 18.9, -92],
    jupiter: [15.9, 9.3, -92], saturn: [8.6, -12.6, -92], uranus: [-3, 17, -92], neptune: [-12.4, 18.2, -92],
  },
  tall: {
    sun: [111, 103, -175], mercury: [21.4, 8.8, -171], venus: [21.4, .9, -171], earth: [21.4, -7, -171], moon: [23.7, -6, -171], mars: [21.4, -14.9, -171],
    jupiter: [5.3, -.4, -171], saturn: [-3.3, -26.2, -171], uranus: [-17.5, 4.9, -171], neptune: [-17.5, -8.3, -171],
  },
}
const PORTRAIT_SUN = new Vector3(.88, .20, .30).normalize()
/** In the tour the light always comes from the right and a little from behind the camera. */
export const TOUR_SUN = new Vector3(.80, .10, .59).normalize()

const Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), euler = new Euler(), v = new Vector3(), w = new Vector3()
const lean = (q: Quaternion, id: BodyId, round = 0) => q.setFromAxisAngle(Y, round).multiply(turn.setFromAxisAngle(Z, -BODIES[id].tilt * Math.PI / 180))
const turn = new Quaternion()
export const sizeOf = (id: BodyId) => BODIES[id].km / UNIT_KM
export const lookFrom = (out: Quaternion, yaw: number, pitch: number) => out.setFromEuler(euler.set(-pitch, yaw, 0, 'YXZ'))

/** Moons wait beside the planet: right, up and towards the camera, in planet radii. Their true distances are far larger. */
const WAITING: Partial<Record<BodyId, Place>> = {
  moon: [1.04, .46, 1.5], io: [1.12, .16, 1.9], europa: [.86, .55, 1.8], ganymede: [.98, -.36, 1.9], callisto: [-.92, -.34, 1.9],
  enceladus: [1.2, 1.02, 1.5], titan: [1.9, .62, 1], triton: [1.3, .42, .9],
}
/** On a phone there is more room above and below than at the sides. */
const WAITING_TALL: typeof WAITING = {
  moon: [.62, -.6, 1.5], io: [.66, -.6, 1.9], europa: [.7, .55, 1.8], ganymede: [.2, -.72, 1.9], callisto: [-.62, -.62, 1.9],
  enceladus: [.9, 1.5, 1.5], titan: [1.7, 1, 1], triton: [.75, -.8, .9],
}
/** What the second look does to the camera: turn and tilt, in radians. */
const SECOND: Partial<Record<BodyId, readonly [number, number]>> = { earth: [-2.42, .16], saturn: [-2.62, -.36] }
const HOME_PITCH: Partial<Record<BodyId, number>> = { saturn: .36, uranus: .2, earth: .28, sun: .05, jupiter: .1, mars: .1, enceladus: -.62, triton: -.3, pluto: .3 }

/** What the visitor sets while looking; read every frame. */
export type Live = { spread: number; at: number; start: number; today: number; eye: Vector3 }

export function arrange(slots: Slots, view: View, live: Live, shape: Shape, aspect: number): Camera {
  for (const id of BODY_IDS) slots[id].on = false
  const put = (id: BodyId, p: Vector3 | Place, r = sizeOf(id), sun: Vector3 = TOUR_SUN, round = 0) => {
    const s = slots[id]
    s.on = true; s.r = r; s.sun.copy(sun); lean(s.q, id, round)
    if (p instanceof Vector3) s.p.copy(p); else s.p.set(p[0], p[1], p[2])
    return s
  }
  const upright = shape === 'tall'
  if (view.mode === 'family' || (view.mode === 'real' && view.step === 'apart')) {
    const places = PORTRAIT[upright ? 'tall' : 'wide'], stretch = view.mode === 'real' ? live.spread : 0
    // A window that is wider or narrower than the portrait was composed for keeps everyone in it.
    const squeeze = upright ? Math.min(1.12, aspect / .47) : Math.min(1.25, Math.max(.8, aspect / 1.6))
    const home = placeOf('earth', live.today)
    for (const id of ['sun', ...PLANET_IDS] as const) {
      const [x, y, z] = places[id], s = put(id, [id === 'sun' && !upright ? x + (aspect / 1.6 - 1) * 48 : x * squeeze, y, z], sizeOf(id), PORTRAIT_SUN, id === 'saturn' ? .25 : 0)
      if (id === 'saturn') s.q.premultiply(turn.setFromAxisAngle(X, .2))
      if (stretch > 0 && id !== 'earth') {
        const there = id === 'sun' ? v.set(0, 0, 0) : v.set(...placeOf(id, live.today))
        const far = there.distanceTo(w.set(...home)) * AU, near = s.p.length()
        s.p.multiplyScalar((far / near) ** stretch)
      }
    }
    const [x, y, z] = places.moon, moon = put('moon', [x * squeeze, y, z], sizeOf('moon'), PORTRAIT_SUN)
    if (stretch > 0) {
      v.copy(moon.p).sub(slots.earth.p); const near = v.length(), far = EARTH_MOON_KM / UNIT_KM
      moon.p.copy(slots.earth.p).add(v.normalize().lerp(w.set(-.16, .1, -1).normalize(), stretch).normalize().multiplyScalar(near * (far / near) ** stretch))
    }
    if (view.mode === 'real') return { target: new Vector3(), away: 0, yaw: 0, pitch: 0, limits: { yaw: .5, pitch: [-.35, .35], zoom: [1, 1] }, room: { x: .5, y: upright ? .5 : .47 } }
    return { target: new Vector3(0, 0, upright ? -171 : -92), away: upright ? 171 : 92, yaw: 0, pitch: 0, limits: { yaw: .5, pitch: [-.3, .4], zoom: [.55, 1.5] }, room: { x: .5, y: .5 } }
  }
  if (view.mode === 'visit') {
    const { body } = view, r = sizeOf(body), parent = BODIES[body].parent
    const self = put(body, [0, 0, 0])
    // Pluto's north, the half New Horizons saw, points below the plane of the planets. Here it is up.
    if (body === 'pluto') self.q.setFromAxisAngle(Z, -.3)
    const stop = parent ?? body
    if (parent) {
      // The planet hangs behind its moon, exactly as large as it looks from there.
      v.set(upright ? .16 : .34, upright ? .26 : .17, -1).normalize().multiplyScalar(BODIES[body].away! / UNIT_KM + r)
      put(parent, v)
    } else for (const id of moonsOf(body)) { const [x, y, z] = (upright ? WAITING_TALL : WAITING)[id]!; put(id, [x * r, y * r, z * r]) }
    if (stop !== 'sun') put('sun', v.copy(TOUR_SUN).multiplyScalar(SUN_AU[stop as keyof typeof SUN_AU] * AU))
    const shown = body === 'saturn' ? (upright ? 1.95 : 1.62) : body === 'uranus' ? 1.3 : 1
    const share = upright ? Math.min(.62 * aspect / .47, .8) * aspect * .67 : shape === 'low' ? .31 : .312
    const second = view.more ? SECOND[body] : undefined, pitch = HOME_PITCH[body] ?? .14
    return {
      target: new Vector3(), away: r * shown / (HALF * share * 2), yaw: second ? second[0] : 0, pitch: second ? second[1] : pitch,
      limits: { yaw: Infinity, pitch: [-1.5, 1.5], zoom: [.36, 3.2] }, room: upright ? { x: .5, y: .575 } : { x: .615, y: .515 },
    }
  }
  if (view.mode === 'real' && view.step === 'row') {
    // Side by side on a wide window, one below the other on a tall one.
    const sun = v.set(.34, .42, .84).normalize().clone(), places = rowPlaces(), end = EARTH_MOON_KM / UNIT_KM
    const spot = (far: number, out = 0): Place => { const x = Math.sqrt(far * far - out * out); return upright ? [0, -x, out] : [x, 0, out] }
    put('earth', [0, 0, 0], undefined, sun)
    for (const id of PLANET_IDS) if (id !== 'earth') put(id, spot(places[id] / UNIT_KM), undefined, sun)
    // Saturn's axis lies along the row.
    slots.saturn.q.setFromAxisAngle(Z, upright ? 0 : -Math.PI / 2)
    slots.venus.q.setFromAxisAngle(Z, Math.PI)
    // The Moon stands a touch nearer the camera, or Neptune would hide it.
    put('moon', spot(end, 4.2), undefined, sun)
    const half = end / 2
    return {
      target: upright ? new Vector3(0, -half, 0) : new Vector3(half, 0, 0), away: upright ? half / (HALF * .47) : end * (shape === 'low' ? .86 : .59) / (HALF * aspect), yaw: upright ? 0 : -.16, pitch: .12,
      limits: { yaw: 1.3, pitch: [-1.2, 1.2], zoom: [.12, 1.6] }, room: { x: shape === 'low' ? .65 : .5, y: upright ? .655 : shape === 'low' ? .5 : .6 },
    }
  }
  if (view.mode === 'real') {
    for (const id of PLANET_IDS) {
      const [x, y, z] = placeOf(id, live.today)
      v.set(x, y, z).multiplyScalar(AU); w.copy(v).normalize().negate(); put(id, v, undefined, w.clone())
    }
    put('sun', [0, 0, 0])
    v.copy(slots.earth.p).add(w.set(.62, .2, .75).normalize().multiplyScalar(EARTH_MOON_KM / UNIT_KM)); put('moon', v, undefined, slots.earth.sun)
    return { target: live.eye, away: 0, yaw: 0, pitch: 0, limits: { yaw: Infinity, pitch: [-1.5, 1.5], zoom: [1, 1] }, room: { x: .5, y: .5 } }
  }
  const { centre } = view as Extract<View, { mode: 'time' }>, days = live.start + live.at * CENTRES[centre] * 365.25
  const reach = { earth: 1.62, mars: 1.72, jupiter: 10.4, neptune: 31 }[centre] * 10
  const away = reach / (HALF * (upright ? aspect * .7 : Math.min(.74, aspect * .45)))
  const mark = away * (upright ? .0125 : .0105)
  put('sun', [0, 0, 0], mark * 1.5)
  for (const id of PLANET_IDS) {
    if ((centre === 'earth' || centre === 'mars') && PLANET_IDS.indexOf(id) > 3) continue
    const inner = PLANET_IDS.indexOf(id) < 4, crowded = !inner || centre === 'earth' || centre === 'mars' ? 1 : .42
    v.set(...placeOf(id, days)).multiplyScalar(10); w.copy(v).normalize().negate()
    put(id, v, mark * crowded * (inner ? { mercury: .74, venus: .98, earth: 1, mars: .84 }[id as 'mercury'] : id === 'saturn' ? 1.05 : 1.25), w.clone())
  }
  return { target: new Vector3(), away, yaw: 0, pitch: 1.0, limits: { yaw: Infinity, pitch: [.12, 1.52], zoom: [.16, 2.2] }, room: upright ? { x: .5, y: .45 } : { x: .5, y: .46 } }
}

/** Bodies that carry a name in each view. */
export function named(view: View): readonly BodyId[] {
  if (view.mode === 'family') return PLANET_IDS
  if (view.mode === 'visit') return BODIES[view.body].parent ? [BODIES[view.body].parent!] : moonsOf(view.body)
  if (view.mode === 'time') return ['sun', ...(view.centre === 'earth' || view.centre === 'mars' ? PLANET_IDS.slice(0, 4) : view.centre === 'jupiter' ? PLANET_IDS.slice(4, 6) : PLANET_IDS.slice(4))]
  return view.step === 'row' ? ['earth', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'moon'] : view.step === 'fly' ? ['sun', ...PLANET_IDS, 'moon'] : ['sun', ...PLANET_IDS]
}
