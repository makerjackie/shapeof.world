/** The road from the Sun outwards: where the planets and the signs stand, and how a swipe carries you along it. */
import { AU, BODIES, FARTHEST_KM, LIGHT_KM, PLANET_IDS, placeOf, SUN, VOYAGER_AU, clamp, type PlanetId } from './model'

export type SignRow = { zh: string; en: string; /** Smaller than the main line. */ low?: boolean }
export type Sign = { tone: 'green' | 'brown' | 'blue' | 'limit' | 'yellow'; rows: SignRow[] }
export type Stop = {
  id: string
  /** Light-seconds from the middle of the Sun. */
  s: number
  /** Where a swipe comes to rest, just before it. */
  rest: number
  planet?: PlanetId
  sign?: Sign
  /** Width of the board in light-seconds. */
  size?: number
  /** The ride waits here instead of drifting on at the speed of light. */
  stay?: boolean
}
/** The ride begins just above the Sun's face. */
export const START = SUN + .35
const BEFORE = 6.2
const board = (id: string, s: number, tone: Sign['tone'], rows: SignRow[], size = 2.1, stay = false): Stop => ({ id, s, rest: s - BEFORE * size / 2.1, sign: { tone, rows }, size, stay })
/** Directions in which the planets stand beside the road, seen from where the ride stops. */
export const ASIDE = 1.02
export const stationLead = (id: PlanetId, far: number) => BODIES[id].mean / LIGHT_KM * far * Math.cos(ASIDE)

const signs: Stop[] = [
  board('limit', 9.2, 'limit', [{ zh: '299,792', en: '299,792' }, { zh: '太阳系高速 · 全程 45 亿公里', en: 'Solar Expressway · 4.5 billion km', low: true }], 1.5),
  board('empty', 60 + BEFORE, 'green', [{ zh: '水星　3,800 万公里', en: 'Mercury　38 million km' }, { zh: '途中无服务区', en: 'No services' }]),
  board('drive', 275, 'green', [{ zh: '从太阳开车到这里', en: 'Driving here from the Sun' }, { zh: '78 年', en: '78 years' }]),
  board('sunlight', 430, 'yellow', [{ zh: '这里的阳光', en: 'Sunlight here' }, { zh: '7 分 10 秒前出发', en: 'left 7 min 10 s ago' }]),
  board('farthest', placeOf('earth') + FARTHEST_KM / LIGHT_KM, 'blue', [{ zh: '人类到过的最远处', en: 'Farthest humans have been' }, { zh: '离地球 40.7 万公里', en: '407,000 km from Earth' }], .42, true),
  board('belt', 1180, 'brown', [{ zh: '小行星带', en: 'Asteroid Belt' }, { zh: '请放心驾驶', en: 'Drive on, nothing to hit' }]),
  board('toilet', 1900, 'blue', [{ zh: '最近的厕所', en: 'Nearest restroom' }, { zh: '身后 4.2 亿公里', en: '420 million km back' }]),
  board('call', 3700, 'green', [{ zh: '给家里打电话', en: 'Calling home' }, { zh: '53 分钟后接通', en: 'connects in 53 min' }]),
  board('nothing', 6900, 'green', [{ zh: '此路段', en: 'This stretch' }, { zh: '什么都没有', en: 'nothing at all' }]),
  board('guest', 12500, 'brown', [{ zh: '海王星　上一位访客', en: 'Neptune　Last visitor' }, { zh: '1989 年 8 月 25 日', en: '25 August 1989' }]),
  board('pluto', 39.48 * AU, 'brown', [{ zh: '冥王星　出口', en: 'Pluto　Exit' }, { zh: '2006 年起改称矮行星', en: 'a dwarf planet since 2006' }]),
  board('voyager', VOYAGER_AU * AU, 'blue', [{ zh: '旅行者 1 号在此', en: 'Voyager 1 is here' }, { zh: '太小，看不见', en: 'too small to see' }]),
  board('end', VOYAGER_AU * AU + 420, 'green', [{ zh: '下一出口　比邻星', en: 'Next exit　Proxima Centauri' }, { zh: '4 年 3 个月', en: '4 years 3 months' }], 2.1, true),
]
/** `far` is how many planet radii away the ride stops; it depends on the shape of the screen. */
export function routeFor(far: (id: PlanetId) => number): Stop[] {
  return [...signs, ...PLANET_IDS.map(id => ({ id, s: placeOf(id), rest: placeOf(id) - stationLead(id, far(id)), planet: id, stay: true }))].sort((a, b) => a.s - b.s)
}
export const STOP_IDS = ['start', ...routeFor(() => 5).map(s => s.id)]
export const LAST = signs[signs.length - 1].s

/**
 * One swipe: from here to there, creeping away from one end and creeping up to the other, so that both ends can be
 * seen although the middle is thousands of times faster.
 */
export class Flight {
  tau = 0
  auto = true
  readonly seconds: number
  private k: number
  constructor(readonly from: number, readonly to: number, readonly stop: number, quick = false) {
    const long = Math.abs(to - from); this.seconds = quick ? .3 : clamp(1.6 + .36 * Math.log(long + 1), 1.9, 5.6)
    let k = 5; for (let i = 0; i < 24; i++) k = 2 * Math.log(Math.max(long * k / (this.seconds * 1.6), 3.4))
    this.k = k
  }
  at(tau: number) {
    if (tau <= 0) return this.from; if (tau >= 1) return this.to
    const f = (x: number) => 1 / (1 + Math.exp(-x)), a = f(-this.k / 2), b = f(this.k / 2)
    return this.from + (this.to - this.from) * (f(this.k * (tau - .5)) - a) / (b - a)
  }
}

export class Ride {
  s = START
  /** Light-seconds a second. One is the speed of light. */
  speed = 0
  /** The last stop reached; -1 before the first. */
  at = -1
  parked = false
  running = false
  flight: Flight | null = null
  /** Length of the last swipe in km, once it has landed. */
  onLand: (km: number) => void = () => {}
  constructor(public route: Stop[], private quick = () => false) {}

  begin() { this.s = START; this.at = -1; this.parked = false; this.running = true; this.flight = null }
  jump(id: string) {
    const i = this.route.findIndex(r => r.id === id); this.running = true; this.flight = null
    if (i < 0) return this.begin()
    this.at = i; this.s = this.route[i].rest; this.parked = !!this.route[i].stay
  }
  /** The stop a swipe leads to. */
  next(way: 1 | -1) {
    if (way > 0) { const i = this.route.findIndex((r, n) => n > this.at && r.rest > this.s + .02); return i < 0 ? null : i }
    for (let i = this.route.length - 1; i >= 0; i--) if (this.route[i].rest < this.s - 6 || (i < this.at && this.route[i].rest < this.s - .02)) return i
    return this.s > START + .5 ? -1 : null
  }
  go(target: number, auto = true) {
    const to = target < 0 ? START : this.route[target].rest
    this.running = true; this.flight = new Flight(this.s, to, target, this.quick()); this.flight.auto = auto; this.parked = false
    return this.flight
  }
  push(way: 1 | -1, auto = true) { const i = this.next(way); return i === null ? null : this.go(i, auto) }
  step(dt: number) {
    const before = this.s, f = this.flight
    if (f) {
      if (f.auto) f.tau = Math.min(1, f.tau + dt / f.seconds)
      this.s = f.at(f.tau)
      if (f.tau >= 1) { this.flight = null; this.at = f.stop; this.parked = f.stop >= 0 && !!this.route[f.stop].stay; this.onLand(Math.abs(f.to - f.from) * LIGHT_KM) }
      else if (f.auto === false && f.tau <= 0) this.s = f.from
    } else if (this.running && !this.parked) {
      this.s = Math.min(this.s + dt, LAST - .6)
      const i = this.route.findIndex((r, n) => n > this.at && before < r.rest && this.s >= r.rest)
      if (i >= 0) { this.at = i; if (this.route[i].stay) { this.s = this.route[i].rest; this.parked = true } }
    }
    this.speed = dt > 0 ? (this.s - before) / dt : 0
  }
}
