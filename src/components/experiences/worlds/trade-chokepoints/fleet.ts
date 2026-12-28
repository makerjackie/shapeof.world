/**
 * The ships. Each one sails the shortest open route between its two ports. When a gate shuts in front of it, a ship that is close goes
 * on and joins the line, waits, and turns round when its turn comes; one that is far hears about it and changes course. A ship with no
 * way left waits. Pure arithmetic, in chart degrees and kilometres; stage.ts draws it.
 */
import { along, endOf, homeward, LANES, latitude, type Cargo, type Closed, type Edge, type GateId, type Leg, type Spot } from './network'
import { KM_A_DAY } from './facts'

export type Ship = {
  cargo: Cargo; lane: number; from: string; to: string
  edge: Edge; dir: 1 | -1; s: number
  /** Gates this ship knows to be shut. */
  closed: Closed
  /** Heading for a shut gate, to wait there. */
  gate: GateId | null; rank: number; waited: number
  /** Seconds until news of a change arrives. */
  news: number
  /** Seconds left in port; 0 at sea. */
  port: number
  file: number; seed: number
  /** As drawn: place, heading, speed as a share of the usual, size. */
  x: number; y: number; heading: number; pace: number; size: number; side: number
}
export type Scale = {
  /** Screen pixels to a chart degree, and the length of a ship in pixels. */
  ppu: number; length: number
  /** Days at sea to a second on screen. */
  rate: number
}

const spot: Spot = { x: 0, y: 0, dx: 1, dy: 0, room: 1 }
const turn = (from: number, to: number) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d }
/** Kilometres to the end of the leg the ship is on. */
const rest = (ship: Ship) => ship.dir > 0 ? ship.edge.km - ship.s : ship.s
const toGate = (edge: Edge, dir: number, s: number) => (edge.gateAt - s) * dir

export class Fleet {
  ships: Ship[] = []
  closed: Closed = new Set()
  /** Ships that reached the line stay in it, as in March 2021. */
  hold = false
  waiting = 0
  private left: Partial<Record<string, number>> = {}
  private clock = 0
  private random: () => number

  constructor(count: number, seed = 7) {
    this.random = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
    const total = LANES.reduce((sum, lane) => sum + lane.weight, 0), files: Record<string, number> = {}
    LANES.forEach((lane, index) => {
      const n = Math.max(4, Math.round(lane.weight / total * count)), file = files[lane.to] = (files[lane.to] ?? -1) + 1
      for (let i = 0; i < n; i++) {
        const back = i % 2 === 1
        const ship: Ship = {
          cargo: lane.cargo, lane: index, from: back ? lane.to : lane.from, to: back ? lane.from : lane.to, edge: null!, dir: 1, s: 0, closed: this.closed,
          gate: null, rank: 0, waited: 0, news: 0, port: 0, file: file % 3, seed: this.random(), x: 0, y: 0, heading: NaN, pace: 1, size: 1, side: 0,
        }
        this.place(ship, (i + .3 + this.random() * .5) / n)
        this.ships.push(ship)
      }
    })
  }
  /** Puts a ship a share of the way along its voyage. */
  private place(ship: Ship, share: number) {
    const tree = homeward(ship.to, ship.closed), start = tree.get(ship.from)
    if (!start?.leg) { this.moor(ship); return }
    let km = share * start.km, node = ship.from
    while (true) {
      const { leg } = tree.get(node)!
      if (km <= leg!.edge.km || endOf(leg!) === ship.to) { ship.edge = leg!.edge; ship.dir = leg!.dir; ship.s = leg!.dir > 0 ? km : leg!.edge.km - km; break }
      km -= leg!.edge.km; node = endOf(leg!)
    }
    ship.heading = NaN
  }
  private moor(ship: Ship) {
    const leg = homeward(ship.from, new Set()).get(ship.to)?.leg ?? homeward(ship.to, new Set()).get(ship.from)!.leg!
    ship.edge ??= leg.edge
    ship.port = .3 + this.random() * 1.4; ship.gate = null; ship.waited = 0
  }

  /** How far a ship still has to go if it carries on, or if it turns round. */
  private options(ship: Ship, closed: Closed) {
    const tree = homeward(ship.to, closed), { edge, dir, s } = ship
    const shut = edge.gate && closed.has(edge.gate) ? toGate(edge, dir, s) : NaN
    const ahead = shut > 0 ? Infinity : rest(ship) + (tree.get(dir > 0 ? edge.b : edge.a)?.km ?? Infinity)
    const astern = shut < 0 ? Infinity : edge.km - rest(ship) + (tree.get(dir > 0 ? edge.a : edge.b)?.km ?? Infinity)
    return { ahead, astern }
  }
  private replan(ship: Ship) {
    const { ahead, astern } = this.options(ship, ship.closed)
    if (ahead === Infinity && astern === Infinity) return false
    // A short saving is not worth turning a ship round for.
    if (astern + 1200 < ahead) ship.dir = -ship.dir as 1 | -1
    return true
  }
  /** Distance to a gate along the ship's present course, or Infinity if it does not go there. */
  private ahead(ship: Ship, gate: GateId) {
    if (ship.port > 0) return Infinity
    const tree = homeward(ship.to, ship.closed)
    let { edge, dir } = ship, km = 0, s = ship.s
    for (let i = 0; i < 30; i++) {
      if (edge.gate === gate && toGate(edge, dir, s) > 0) return km + toGate(edge, dir, s)
      km += dir > 0 ? edge.km - s : s
      const node = dir > 0 ? edge.b : edge.a, next = tree.get(node)?.leg
      if (!next) return Infinity
      ;({ edge, dir } = next); s = dir > 0 ? 0 : edge.km
    }
    return Infinity
  }

  /** Opens and shuts gates. The nearest `line` ships on each side go on to the gate and wait there. */
  set(closed: Closed, line = 7) {
    const added = [...closed].filter(gate => !this.closed.has(gate)), opened = [...this.closed].some(gate => !closed.has(gate))
    const before = this.closed
    this.closed = closed
    for (const gate of added) {
      const near = this.ships.filter(ship => !ship.gate).map(ship => ({ ship, km: this.ahead(ship, gate) })).filter(({ km }) => km < 9000).sort((a, b) => a.km - b.km), sides: Record<string, number> = {}
      for (const { ship, km } of near) {
        const side = this.sideOf(ship, gate), n = sides[side] = (sides[side] ?? 0) + 1
        // Nothing within a day can stop short and turn at once; the rest follow until the line is long enough.
        if (n <= line || km < 300) { ship.gate = gate; ship.waited = 0; ship.closed = before }
      }
    }
    for (const ship of this.ships) {
      if (ship.gate && !closed.has(ship.gate)) { ship.gate = null; ship.waited = 0; ship.closed = closed }
      if (!ship.gate) ship.news = opened && !added.length ? this.random() * 1.6 : .15 + this.random() * 2.2
    }
    this.left = {}
  }
  /** Which side of the gate a ship is coming from. */
  private sideOf(ship: Ship, gate: GateId) {
    const tree = homeward(ship.to, ship.closed)
    let { edge, dir } = ship
    for (let i = 0; i < 30; i++) {
      if (edge.gate === gate) return gate + dir
      const next = tree.get(dir > 0 ? edge.b : edge.a)?.leg
      if (!next) break
      ;({ edge, dir } = next)
    }
    return gate
  }

  step(dt: number, scale: Scale) {
    this.clock += dt
    const lines = new Map<string, { ship: Ship; km: number }[]>()
    for (const ship of this.ships) {
      if (ship.news > 0 && !ship.gate && (ship.news -= dt) <= 0) { ship.closed = this.closed; if (ship.port <= 0 && !this.replan(ship)) this.strand(ship) }
      if (!ship.gate) continue
      const key = this.sideOf(ship, ship.gate), line = lines.get(key) ?? []
      line.push({ ship, km: this.ahead(ship, ship.gate) }); lines.set(key, line)
    }
    this.waiting = 0
    for (const [key, line] of lines) {
      line.sort((a, b) => a.km - b.km)
      const abreast = line.length > 9 ? 2 : 1
      line.forEach(({ ship, km }, rank) => {
        ship.rank = rank
        const degree = 111.2 * Math.cos(latitude(ship.y || 0) * Math.PI / 180)
        const stop = (scale.length * (.75 + 1.22 * Math.floor(rank / abreast)) / scale.ppu) * degree
        const go = Math.max(-1, Math.min(1, (km - stop) / (KM_A_DAY * scale.rate * .35)))
        this.sail(ship, dt, scale, Math.abs(km - stop) < 1 ? 0 : go, abreast > 1 ? (rank % 2 ? .8 : -.8) : (rank % 2 ? .22 : -.22))
        if (go < .3) { ship.waited += dt; this.waiting++ }
      })
      // One by one, from the back of the line, they give up and turn round.
      const tail = line.at(-1)!.ship, since = this.clock - (this.left[key] ?? -9)
      if (!this.hold && tail.waited > 1.5 && since > .62) {
        const { ahead, astern } = this.options(tail, this.closed)
        if (ahead < Infinity || astern < Infinity) { tail.gate = null; tail.closed = this.closed; tail.waited = 0; this.replan(tail); this.left[key] = this.clock }
      }
    }
    for (const ship of this.ships) if (!ship.gate) this.sail(ship, dt, scale, 1, NaN)
  }
  /** No way to the port any more: go back to where it came from. */
  private strand(ship: Ship) {
    const { from } = ship
    ship.from = ship.to; ship.to = from
    if (!this.replan(ship)) { ship.from = ship.to; ship.to = from; ship.news = 1 }
  }
  private sail(ship: Ship, dt: number, scale: Scale, go: number, inLine: number) {
    if (ship.port > 0) {
      ship.size = Math.max(0, ship.size - dt * 2.4)
      if ((ship.port -= dt) > 0) return
      const start = homeward(ship.to, this.closed).get(ship.from)
      if (!start?.leg) { ship.port = 1; return }
      ship.closed = this.closed; ship.port = 0; ship.news = 0
      ship.edge = start.leg.edge; ship.dir = start.leg.dir; ship.s = ship.dir > 0 ? 0 : ship.edge.km; ship.heading = NaN
    }
    along(ship.edge, ship.s, spot)
    const aim = Math.atan2(spot.dy * ship.dir, spot.dx * ship.dir), off = Number.isNaN(ship.heading) ? 0 : turn(ship.heading, aim)
    // While she swings round she makes little way.
    const want = go * Math.max(.12, Math.cos(off)), gain = 1 - Math.exp(-dt / .28)
    ship.pace += (want - ship.pace) * gain
    ship.s += ship.pace * KM_A_DAY * scale.rate * dt * ship.dir
    while (ship.s < 0 || ship.s > ship.edge.km) {
      const over = ship.s < 0 ? -ship.s : ship.s - ship.edge.km, node = ship.s < 0 ? ship.edge.a : ship.edge.b
      if (node === ship.to) {
        ship.to = ship.from; ship.from = node; ship.s = Math.min(ship.edge.km, Math.max(0, ship.s)); ship.gate = null
        ship.port = .3 + this.random() * 1.2
        return
      }
      const leg = homeward(ship.to, ship.closed).get(node)?.leg
      if (!leg) { ship.s = Math.min(ship.edge.km, Math.max(0, ship.s)); this.strand(ship); return }
      ship.edge = leg.edge; ship.dir = leg.dir; ship.s = leg.dir > 0 ? over : leg.edge.km - over
    }
    along(ship.edge, ship.s, spot)
    const heading = Math.atan2(spot.dy * ship.dir, spot.dx * ship.dir)
    const width = scale.length / scale.ppu
    // Ships keep to the right, in files; in a strait the files close up.
    const free = Math.max(0, spot.room * .62), keep = Number.isNaN(inLine) ? Math.min(free, width * (.2 + ship.file * .34)) : -inLine * Math.min(width * .5, Math.max(free, width * .1))
    if (Number.isNaN(ship.heading)) { ship.heading = heading; ship.side = keep }
    const swing = turn(ship.heading, heading), most = 3.1 * dt
    ship.heading += Math.max(-most, Math.min(most, swing * (1 - Math.exp(-dt / .13))))
    ship.side += (keep - ship.side) * (1 - Math.exp(-dt / .5))
    const right = heading - Math.PI / 2
    // The offset follows the bow, so a ship that turns round comes about in an arc.
    const lean = ship.heading - Math.PI / 2
    ship.x = spot.x + (Math.cos(right) * .35 + Math.cos(lean) * .65) * ship.side
    ship.y = spot.y + (Math.sin(right) * .35 + Math.sin(lean) * .65) * ship.side
    const end = ship.dir > 0 ? ship.edge.b : ship.edge.a, near = end === ship.to ? rest(ship) : 1e9, began = ship.dir > 0 ? ship.edge.a : ship.edge.b, gone = began === ship.from ? ship.edge.km - rest(ship) : 1e9
    const room = scale.length / scale.ppu * 90, size = Math.min(1, near / room, .15 + gone / room)
    ship.size += (size - ship.size) * (1 - Math.exp(-dt / .16))
  }

  /** Runs the sea forward unseen, so a shared link opens on ships already under way. */
  settle(days: number, scale: Scale) {
    for (let t = 0; t < days; t += .12) this.step(.12, { ...scale, rate: 1 })
  }
}
