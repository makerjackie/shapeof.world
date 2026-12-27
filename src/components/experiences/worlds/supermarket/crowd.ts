import {
  AISLES,
  BACK,
  BAYS,
  GATE,
  REGISTERS,
  TILL_Z,
  clamp,
  mix,
  pose,
  present,
  restocker,
  smooth,
  tripAt,
  type Visit,
} from './model'
import { FRUIT } from './fixtures'
import { truckPose } from './camera'
import { returnTrip, traceProgress } from './trail'
import { film, type MarketSession } from './tour'
import type { PersonPose } from './people'

type Body = PersonPose & { still?: boolean; customer?: Visit }
type Footprint = readonly [number, number, number, number]
const obstacles: Footprint[] = [
  ...AISLES.map((x) => [x, 0.05, 0.53, 1.9] as const),
  ...FRUIT.map(([x, z]) => [x, z, 1.26, 0.74] as const),
  ...BAYS.map((x) => [x, BACK, 2.4, 0.526] as const),
  ...REGISTERS.map((x) => [x + 0.94, TILL_Z - 0.21, 0.451, 1.381] as const),
  ...REGISTERS.map((x) => [x + 0.94, TILL_Z - 2.36, 0.28, 0.7] as const),
  [-9.28, -6.27, 3.048, 0.56],
  [7.02, 8.16, 0.66, 1.54],
  [12.81, 6.82, 0.62, 2.53],
  [-12.866, 6.724, 0.381, 2.448],
  [8.456, 8.63, 0.39, 0.65],
  [-11.996, 9.55, 0.39, 0.31],
]
const heading = (p: PersonPose, d: number) => ({ dx: d * Math.sin(p.yaw), dz: d * Math.cos(p.yaw) })
const riding = (p: PersonPose) => p.cart === 'trolley' || p.cart === 'stock'

/** A shopper and cart have separate footprints. This is local visual
 * separation only: never reschedule an event by resolving a drawing overlap.
 * See SOURCE.md for the simplification at intersections and the till. */
function separate(crowd: Body[]) {
  const discs: { p: Body; dx: number; dz: number; r: number }[] = []
  for (const p of crowd) {
    discs.push({ p, dx: 0, dz: 0, r: p.cart === 'basket' ? 0.327 : 0.27 })
    if (riding(p)) discs.push({ p, ...heading(p, p.cart === 'stock' ? 0.93 : 0.83), r: 0.431 })
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < discs.length; i++) {
      const a = discs[i],
        p = a.p
      for (let j = i + 1; j < discs.length; j++) {
        const b = discs[j],
          q = b.p
        if (p === q || (p.still && q.still)) continue
        let dx = p.x + a.dx - (q.x + b.dx),
          dz = p.z + a.dz - (q.z + b.dz)
        if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue
        const min = a.r + b.r
        let d2 = dx * dx + dz * dz
        if (d2 >= min * min) continue
        if (d2 < 0.00001) {
          dx = 0.01
          dz = 0
          d2 = 0.0001
        }
        const d = Math.sqrt(d2)
        const amount = ((min - d) * 0.88) / d
        const weight = p.still ? 0 : q.still ? 1 : p.walk === q.walk ? 0.5 : p.walk > 0.05 ? 0.74 : 0.26
        p.x += dx * amount * weight
        p.z += dz * amount * weight
        q.x -= dx * amount * (1 - weight)
        q.z -= dz * amount * (1 - weight)
      }
      if (p.still || !p.customer) continue
      for (const [x, z, w, h] of obstacles) {
        const dx = p.x + a.dx - x,
          dz = p.z + a.dz - z
        const gx = w + a.r - Math.abs(dx),
          gz = h + a.r - Math.abs(dz)
        if (gx <= 0 || gz <= 0) continue
        if (gx < gz) p.x += gx * (dx < 0 ? -1 : 1)
        else p.z += gz * (dz < 0 ? -1 : 1)
      }
    }
  }
}

const stationary = { yaw: 0, phase: 0, walk: 0, reach: 0, load: 0, cart: 'none', still: true } as const
const pi = Math.PI
export function actors(v: MarketSession, seconds: number) {
  const day = v.day,
    t = v.t
  const people: Body[] = []
  const occupied = REGISTERS.map(() => false)
  let enter = 0,
    exit = 0,
    door = 0
  if (!film(v.shot)) {
    present(day, t, (customer) => {
      const b = customer.basket,
        loc = pose(customer, t)
      const queue = t >= customer.join && t < customer.paid
      const basketHeld = t < customer.paid
      const load = basketHeld
        ? clamp(((t - b.entry) / (customer.join - b.entry)) * 1.72) * Math.min(1, 0.36 + b.dry / 20)
        : 0
      if (queue && t >= customer.start && customer.lane >= 0) occupied[customer.lane] = true
      enter = Math.max(enter, 1 - smooth((t - b.entry - 1.2) / 3.6))
      exit = Math.max(exit, 1 - smooth((Math.abs(t - customer.exit + 2.12) - 1.5) / 3.8))
      people.push({
        ...loc,
        id: b.id,
        role: 'shopper',
        customer,
        cart: b.trolley ? 'trolley' : basketHeld ? 'basket' : 'none',
        load,
        milk: customer.got && t >= customer.pick && basketHeld,
        still: queue,
      })
    })
    for (let i = 0; i < day.plan.lanes && t < day.end; i++) {
      people.push({
        ...stationary,
        id: 8010 + i,
        role: 'cashier',
        x: REGISTERS[i] + 1.737,
        z: TILL_Z + 0.027,
        yaw: -pi / 2 - 0.1,
        reach: occupied[i] ? 0.54 + 0.41 * Math.sin(t * 1.317 + i) : 0.07,
      })
    }
    const run = tripAt(day, t)
    if (run) {
      const a = restocker(day.plan.bay, run, t)
      // Park parallel to the shelf, with the two crates centred on the bay.
      const park = 0.94 * smooth((a.x - GATE) / 1.8)
      a.x -= park * Math.sin(a.yaw)
      a.z -= park * (t >= run.arrive ? 0.38 : 0) * Math.cos(a.yaw)
      door = 1 - smooth((Math.abs(a.z + 7) - 1.55) / 1.32)
      people.push({ ...a, id: 8073, role: 'stocker', cart: 'stock', still: true })
    } else {
      // Prep between trips. The time warp never changes inventory by itself.
      const x = -2.76 + 1.29 * Math.sin(t * 0.116)
      people.push({
        ...stationary,
        id: 8073,
        role: 'stocker',
        x,
        z: -9.702,
        yaw: Math.cos(t * 0.116) > 0 ? pi / 2 : -pi / 2,
        walk: 0.45,
        phase: t,
        reach: 0.11,
      })
    }
    people.push({
      ...stationary,
      id: 8102,
      role: 'clerk',
      x: -9.014,
      z: -10.026,
      yaw: pi,
      reach: 0.42 + 0.39 * Math.cos(0.93 * t),
    })
    people.push({
      ...stationary,
      id: 8103,
      role: 'clerk',
      x: 7.28 + 2.363 * Math.sin(0.111 * t),
      z: -9.337,
      yaw: pi / 2 + pi * smooth(-Math.cos(0.111 * t) * 4 + 0.5),
      walk: 0.61,
      phase: t * 1.37,
    })
    people.push({
      ...stationary,
      id: 8104,
      role: 'clerk',
      x: 8.44,
      z: -0.215,
      yaw: pi,
      reach: 0.48 + 0.4 * Math.sin(t * 0.705),
    })
    if (t < day.end) {
      people.push({
        ...stationary,
        id: 8105,
        role: 'clerk',
        x: -9.73 + 0.98 * Math.sin(t * 0.233),
        z: -4.867,
        yaw: pi,
        phase: t,
        walk: 0.2,
        reach: 0.58 + 0.38 * Math.cos(t),
      })
    }
    separate(people)
  } else {
    const u = v.u
    const stock = v.shot === 'restock'
    const worker = truckPose(stock ? u : 0, day.plan.bay)
    door = stock ? 1 : 0
    if (stock) people.push({ ...worker, id: 8073, role: 'stocker', cart: 'stock' })
    if (v.shot === 'dock') {
      const k = smooth((u - 0.46) / 0.221)
      people.push({
        ...stationary,
        id: 8102,
        role: 'clerk',
        x: mix(-10.958, -9.16, k),
        z: mix(-9.528, -10.012, k),
        yaw: mix(-pi / 2, -pi, k),
        walk: Math.sin(k * pi),
        phase: k * 9.6,
        reach: smooth((u - 0.252) / 0.18) * (1 - smooth((u - 0.727) / 0.167)),
      })
    }
    if (v.shot === 'cold') {
      people.push({
        ...stationary,
        id: 8073,
        role: 'stocker',
        x: -1.369,
        z: -9.455,
        yaw: pi - 0.27,
        reach: 0.46 + 0.43 * Math.sin(seconds * 1.86),
      })
    }
    if (v.shot === 'rewind') {
      people.push({
        ...stationary,
        id: 8102,
        role: 'clerk',
        x: -9.2,
        z: -10.005,
        yaw: pi,
        reach: 0.42 + 0.39 * Math.cos(0.93 * seconds),
      })
      const s = clamp((returnTrip.getLength() * traceProgress(u) - 1.9) / (BAYS[2] - GATE + 4.79))
      const back = truckPose(0.065 + 0.727 * (1 - s), 2)
      if (u > 0.156 || v.orbit)
        people.push({
          ...back,
          id: 8073,
          role: 'stocker',
          cart: 'stock',
          load: 0.6875 * (1 - smooth((s - 0.93) / 0.07)),
        })
      door = 1
    }
    if (stock || v.shot === 'rewind') {
      // Context of the pre-opening receiving shift.
      people.push({
        ...stationary,
        id: 8104,
        role: 'clerk',
        x: 8.4,
        z: -0.184,
        yaw: pi,
        reach: 0.4 + 0.4 * Math.sin(seconds),
      })
      people.push({
        ...stationary,
        id: 8105,
        role: 'clerk',
        x: -10.8,
        z: -4.812,
        yaw: pi,
        reach: 0.37 + 0.35 * Math.cos(seconds),
      })
    }
  }
  return { people, occupied, enter, exit, door }
}
