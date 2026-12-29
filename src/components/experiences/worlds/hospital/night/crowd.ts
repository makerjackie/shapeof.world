import { along, lane, lengthOf, placeOf, route, wardOf, FLOORS, LIFT, type Place, type Point } from './places'
import { BAYS, boarding, count, spotOf, ZHOU, type Night, type Path, type Spot } from './model'

export type Build = 'man' | 'woman' | 'staff' | 'elder'
/** One person as the picture needs them this frame. */
export type Figure = {
  key: string; build: Build; tint: string; hair: string
  x: number; y: number; z: number; floor: number; yaw: number
  phase: number; walk: number; sit: number; work: number; lie: number; flip: number; lift: number
  /** Being wheeled along on a trolley. */
  cart: boolean
  shown: number
  path?: Path
}
type Walker = Figure & { spot: string; at: Place; from: Place; points: Point[] | null; gone: number; whole: number; speed: number; lying: boolean }

const coats = ['#b9b2a4', '#8f999c', '#a8a08f', '#77838a', '#c3bcae', '#969083', '#a3aeb0', '#7f7a70']
const hairs = ['#4c4743', '#5d554d', '#3f3d3c', '#77706a']
export const RED = '#ff692d'
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (from: number, to: number, dt: number, rate = 7) => to + (from - to) * Math.exp(-dt * rate)

function walker(key: string, build: Build, tint: string, at: Place, hair = hairs[key.length % 4]): Walker {
  return {
    key, build, tint, hair, x: at.x, y: FLOORS[at.floor], z: at.z, floor: at.floor, yaw: at.yaw ?? 0, phase: 0, walk: 0, sit: 0, work: 0, lie: 0, flip: 1, lift: 0,
    cart: false, shown: 1, spot: '', at, from: at, points: null, gone: 0, whole: 0, speed: 3, lying: false,
  }
}
function settle(w: Walker) {
  const { at } = w
  w.points = null; w.x = at.x; w.z = at.z; w.floor = at.floor; w.y = FLOORS[at.floor]; w.yaw = at.yaw ?? 0; w.walk = 0
  w.sit = at.pose === 'sit' ? 1 : 0; w.lie = at.pose === 'lie' ? 1 : 0; w.work = at.pose === 'work' ? 1 : 0
  w.lift = at.lift ?? 0; w.flip = at.flip ?? 1; w.lying = !!w.lie; w.cart = false; w.shown = at.pose === 'gone' ? 0 : 1
}
function send(w: Walker, key: string, to: Place, still: boolean, lying: boolean) {
  if (w.spot === key) return
  const moving = !!w.points
  w.spot = key; w.from = w.at; w.at = to
  if (still) { settle(w); return }
  // Somebody turning round half-way starts again from where they stand; inside the lift they first reach a floor.
  w.points = route(moving ? { ...w.from, floor: w.floor } : w.from, moving ? [w.x, FLOORS[w.floor], w.z] : null, to)
  w.whole = lengthOf(w.points); w.gone = 0; w.lying = lying; w.shown = Math.max(w.shown, .02)
  w.speed = Math.min(15, Math.max(2.6, w.whole / 2.3))
  if (!lying) w.lie = 0
  w.cart = lying
}
function step(w: Walker, dt: number) {
  if (w.points) {
    w.gone += w.speed * dt
    const { p, dir } = along(w.points, w.gone), rising = Math.abs(dir[1]) > .5, near = w.whole - w.gone
    w.x = p[0]; w.y = p[1]; w.z = p[2]
    if (!rising) w.floor = FLOORS.reduce((best, y, i) => Math.abs(y - p[1]) < Math.abs(FLOORS[best] - p[1]) ? i : best, 0)
    w.walk = ease(w.walk, rising || w.lying ? 0 : Math.min(1, near * 2), dt, 10)
    // A stride is 1.4 m; hurrying figures take longer ones rather than a blur of legs.
    w.phase += rising ? 0 : Math.min(w.speed, 3.4) * dt / 1.4
    const heading = rising ? 0 : Math.atan2(dir[0], dir[2])
    w.yaw = w.lying ? ease(w.yaw, near < 1 ? w.at.yaw ?? 0 : 0, dt, 5) : w.yaw + wrap(heading - w.yaw) * (1 - Math.exp(-dt * 11))
    w.sit = ease(w.sit, 0, dt, 12); w.work = 0; w.lie = w.lying ? 1 : 0; w.lift = ease(w.lift, w.lying && near < 1 ? w.at.lift ?? 0 : 0, dt)
    w.flip = near < 1.2 ? w.at.flip ?? 1 : w.flip
    w.shown = ease(w.shown, w.at.pose === 'gone' && near < 12 ? 0 : 1, dt, 5)
    if (w.gone >= w.whole) { const yaw = w.yaw, sit = w.sit; settle(w); if (!w.lie) { w.yaw = yaw; w.sit = sit } }
    return
  }
  const { at } = w
  w.walk = ease(w.walk, 0, dt, 9); w.sit = ease(w.sit, at.pose === 'sit' ? 1 : 0, dt, 8); w.work = ease(w.work, at.pose === 'work' ? 1 : 0, dt, 6)
  if (!w.lie) w.yaw += wrap((at.yaw ?? 0) - w.yaw) * (1 - Math.exp(-dt * 8))
}

const keyOf = (s: Spot) => 'n' in s ? s.at + s.n : s.at
const T = Math.PI
/** Everyone in the building: those who come through the door, those already upstairs, and the people on duty. */
export function createCrowd(night: Night) {
  let plan = night, clock = 0, tick = 0
  const visitors = night.paths.map(p => walker('p' + p.id, p.id === ZHOU ? 'elder' : p.id % 5 === 2 || p.id % 3 === 1 ? 'woman' : 'man',
    p.id === ZHOU ? RED : coats[(p.id * 5) % coats.length], placeOf({ at: 'away' }), p.id === ZHOU ? '#5b5751' : hairs[p.id % 4]))
  const residents = night.residents.map(r => walker('r' + r.ward, r.ward % 2 ? 'woman' : 'man', coats[(r.ward * 3 + 1) % coats.length], placeOf({ at: 'ward', n: r.ward }), hairs[r.ward % 4]))
  for (const w of residents) { w.spot = 'ward'; settle(w) }
  const white = '#e9e7df', scrub = '#b7c4c4', green = '#5c8a7e', navy = '#8b979d'
  const duty: Walker[] = [
    walker('triage', 'staff', scrub, { floor: 1, x: -11.72, z: -4.05, yaw: T / 2, pose: 'work' }),
    walker('doctor1', 'staff', white, { floor: 1, x: -2, z: -3.7, yaw: T, pose: 'work' }),
    walker('doctor2', 'staff', white, { floor: 1, x: 5.2, z: -3.7, yaw: T, pose: 'work' }),
    walker('nurse1', 'staff', scrub, { floor: 1, x: 1, z: -1.4, yaw: 1 }),
    walker('desk4', 'staff', scrub, { floor: 4, x: -9.75, z: -3.95, pose: 'work' }),
    walker('desk5', 'staff', scrub, { floor: 5, x: -8.3, z: -3.95, pose: 'work' }),
    walker('round', 'staff', scrub, { floor: 5, x: -10.6, z: -4.4, yaw: .6 }),
    walker('op1', 'staff', green, { floor: 3, x: -5.0, z: -4.4, pose: 'work' }), walker('op2', 'staff', green, { floor: 3, x: -4.25, z: -4.42, pose: 'work' }),
    walker('op3', 'staff', green, { floor: 3, x: -3.9, z: -2.95, yaw: T, pose: 'work' }), walker('op4', 'staff', green, { floor: 3, x: -6.0, z: -3.75, yaw: T / 2 }),
    walker('lab1', 'staff', white, { floor: 2, x: -6.9, z: -3.65, pose: 'work' }), walker('lab2', 'staff', white, { floor: 2, x: -9.4, z: -5.2, yaw: T, pose: 'work' }),
    walker('pharm', 'staff', white, { floor: 2, x: 4.4, z: -3.8, pose: 'work' }), walker('ct', 'staff', scrub, { floor: 0, x: 2.9, z: -4.2, yaw: T, pose: 'work' }),
    walker('kin1', 'woman', coats[0], { floor: 3, x: -10.9, z: -5.85, yaw: .15, pose: 'sit' }), walker('kin2', 'man', coats[3], { floor: 3, x: -10.2, z: -5.85, yaw: -.2, pose: 'sit' }),
  ]
  for (const w of duty) settle(w)
  const by = Object.fromEntries(duty.map(w => [w.key, w]))
  const porter = walker('porter', 'staff', navy, { floor: 1, x: 9, z: -1.3, pose: 'gone' }); settle(porter)
  const all: Walker[] = [...visitors, ...residents, ...duty, porter]

  function rounds(now: number, still: boolean) {
    // Doctors go from bay to bay; those told to wait for a bed need them least.
    const busy = plan.paths.filter(p => now >= p.enter && now < p.left && p.bay < BAYS && !(p.scan && now >= p.scan[0] && now < p.scan[1]))
    const fresh = busy.filter(p => !boarding(p, now)), round = Math.floor(tick / 5)
    for (const [i, id] of (['doctor1', 'doctor2'] as const).entries()) {
      const list = fresh.length > i ? fresh : busy, p = list[(round + i * 2 + (i ? 1 : 0)) % Math.max(1, list.length)]
      const taken = i && by.doctor1.spot === 'b' + p?.bay
      if (p && !taken) send(by[id], 'b' + p.bay, { ...placeOf({ at: 'bay', n: p.bay }), x: placeOf({ at: 'bay', n: p.bay }).x + .12 + i * .2, z: -3.72, yaw: T, pose: 'work' }, still, false)
    }
    const wander: Place[] = [{ floor: 1, x: 1, z: -1.5, yaw: 1 }, { floor: 1, x: 6.4, z: -1.5, yaw: -1 }, { floor: 1, x: -4.9, z: -1.5, yaw: .4 }]
    send(by.nurse1, 'w' + round % 3, wander[round % 3], still, false)
    const ward = Math.floor(tick / 9) % 4, bed = [6, 9, 11, 7][ward], home: Place = { floor: 5, x: -10.6, z: -4.4, yaw: .6 }
    send(by.round, ward % 2 ? 'home' : 'bed' + bed, ward % 2 ? home : { ...wardOf(bed), z: -3.75, yaw: T, pose: 'work' }, still, false)
  }

  /** Bring everyone to where the plan says they are at this minute. Large jumps in time just put them there. */
  function update(next: Night, now: number, dt: number, still: boolean) {
    const jump = still || next !== plan || Math.abs(now - clock) > 45
    plan = next; clock = now; tick += dt
    next.paths.forEach((p, i) => {
      const w = visitors[i], spot = spotOf(p, now), key = keyOf(spot), was = w.spot
      w.path = p
      const wheeled = w.at.pose === 'lie' && (spot.at === 'scan' || spot.at === 'ward' || was === 'scan')
      send(w, key, placeOf(spot), jump || !was, wheeled)
    })
    next.residents.forEach((r, i) => {
      const home = now >= r.until
      send(residents[i], home ? 'home' : 'ward', placeOf(home ? { at: 'away' } : { at: 'ward', n: r.ward }), jump, false)
    })
    rounds(now, jump)
    for (const w of all) if (w !== porter) step(w, dt)
    const moved = visitors.find(w => w.points && w.cart)
    porter.shown = ease(porter.shown, moved ? 1 : 0, dt, 9)
    if (moved) { porter.x = moved.x - 1.42; porter.y = moved.y; porter.z = moved.z; porter.floor = moved.floor; porter.yaw = T / 2; porter.walk = Math.abs(moved.y - FLOORS[moved.floor]) > .05 ? 0 : 1; porter.phase = moved.phase; porter.work = .55 }
    const rider = visitors.find(w => w.points && w.path?.id === ZHOU && Math.abs(w.x - LIFT) < .6) ?? all.find(w => w.points && Math.abs(w.x - LIFT) < .3 && w.z < -1.6)
    return rider ? rider.y : null
  }
  return {
    update, figures: all as readonly Figure[],
    hero: () => visitors[ZHOU] as Figure,
    boarders: (now: number) => visitors.filter(w => boarding(w.path!, now) && !w.points) as readonly Figure[],
    count: (now: number) => count(plan, now),
    lane,
  }
}
export type Crowd = ReturnType<typeof createCrowd>
