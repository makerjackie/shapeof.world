import { acceleration, advance, clamp, LIFT_SPEED, load, mix, OFFSETS, Rail, TRAIN, type Motion } from './model'

// Five vertical handles. Their abscissae never change. The last span is a
// level brake run shared by all layouts, with the platform on the headland.
export const POSTS = [0, 43, 84, 124, 164, 202] as const
export const RANGES = [
  [19, 35],
  [3, 10],
  [12, 35],
  [3, 10],
  [12, 35],
] as const
export const DESIGNS = {
  gentle: [25, 9, 19, 8, 14],
  wild: [35, 3, 19, 4, 17],
  short: [26, 6, 30, 5, 19],
}
export type Design = keyof typeof DESIGNS
export const isPreset = (values: readonly number[], key: Design) => DESIGNS[key].every((v, i) => v === values[i])
export const position = (index: number, y: number) => clamp(Math.round(y * 4) / 4, RANGES[index][0], RANGES[index][1])
export const STATION_Y = 5
export const BRAKE_RUN = 38
export const PULL = -7.8
export const BAYS = 5

/** Quintic Hermite profile with zero tangent at each extremum and shared
 * second derivatives. For each span the two scaled end curvatures have
 * magnitude <= 6, so every control ordinate stays between its two handles.
 * The quintic is monotone, and x increases strictly along the entire ride. */
export function design(values: readonly number[]) {
  const heights = RANGES.map((_, i) => position(i, Number.isFinite(values[i]) ? values[i] : DESIGNS.gentle[i]))
  const y = [...heights, STATION_Y]
  const points: Array<{ s: number; x: number; y: number; angle: number; k: number }> = []
  const peaks: number[] = []
  const gradients = heightGradients(y)
  const r = -1 / gradients[0]
  let s = 0
  function add(x: number, y: number, dy: number, ddy: number) {
    const prev = points.at(-1)
    if (prev) s += Math.hypot(x - prev.x, y - prev.y)
    points.push({ s, x, y, angle: Math.atan(dy), k: ddy / (1 + dy * dy) ** 1.5 })
  }
  // A straight chain with a rounded run-out, tangent to the first hill.
  const slope = 0.63,
    start = -r * slope
  const entry = start + (2.92 - (y[0] - (start * start) / (2 * r))) / slope
  for (let i = 0; i < 92; i++) {
    const x = mix(entry, start, i / 92)
    add(x, y[0] - (start * start) / (2 * r) + (x - start) * slope, slope, 0)
  }
  for (let i = 0; i <= 90; i++) {
    const x = start * (1 - i / 90)
    add(x, y[0] - (x * x) / (2 * r), -x / r, -1 / r)
  }
  for (const p of points) p.s -= s
  s = 0
  peaks.push(0)
  for (let i = 0; i < BAYS; i++) {
    const x = POSTS[i],
      distance = POSTS[i + 1] - x
    const dh = y[i + 1] - y[i]
    const a = 0.5 * gradients[i] * distance ** 2
    const b = 0.5 * gradients[i + 1] * distance ** 2
    const c = 10 * dh - 3 * a + b,
      d = -15 * dh + 3 * a - 2 * b,
      e = 6 * dh - a + b
    for (let j = 1; j <= 200; j++) {
      const u = j / 200
      const height = y[i] + u * u * (a + u * (c + u * (d + u * e)))
      const slope = (u * (2 * a + u * (3 * c + u * (4 * d + 5 * u * e)))) / distance
      const bend = (2 * a + u * (6 * c + u * (12 * d + 20 * e * u))) / distance ** 2
      add(x + u * distance, height, slope, bend)
    }
    peaks.push(s)
  }
  const rail = new Rail(points)
  const brake = rail.end + 5
  return { heights, rail, peaks, brake, station: brake + BRAKE_RUN }
}

function heightGradients(y: number[]) {
  const curvature = POSTS.slice(1).map((x, i) => Math.abs(y[i + 1] - y[i]) / (x - POSTS[i]) ** 2)
  return [-5.94 * curvature[0], ...curvature.slice(1).map((k, i) => (i % 2 ? -1 : 1) * Math.min(0.09, 5.91 * Math.min(k, curvature[i]))), 0]
}

export type Route = ReturnType<typeof design>
export type SeatChoice = 'front' | 'back'
export const seatOffset = (choice: SeatChoice) => (choice === 'front' ? OFFSETS[0] : OFFSETS[3])

/** A run keeps one train mass and four observation positions. The straight
 * braking run starts after the last car clears the hill. Its smooth prescribed
 * velocity law has zero acceleration at both joins and integrates to 38 m. */
export class Circuit {
  route: Route
  train: Motion = { s: 0, v: LIFT_SPEED }
  state: 'ready' | 'chain' | 'coast' | 'return' | 'stalled' | 'braking' | 'lights' | 'parked' = 'ready'
  seat: SeatChoice = 'front'
  light = 0
  furthest = 0
  yaw = 0
  pitch = 0
  private elapsed = 0
  private brakeSpeed = 0
  private rollback = 0
  constructor(values: readonly number[] = DESIGNS.gentle) {
    this.route = design(values)
  }
  get position() {
    return this.train.s + seatOffset(this.seat)
  }
  get force() {
    return load(this.route.rail.at(this.position), this.train.v)
  }
  get done() {
    return this.state === 'stalled' || this.state === 'parked'
  }
  get active() {
    return !this.done && this.state !== 'ready'
  }
  start(ride: boolean) {
    this.train = { s: ride ? PULL : 0, v: LIFT_SPEED }
    this.state = ride ? 'chain' : 'coast'
    this.furthest = this.light = this.elapsed = this.rollback = 0
    this.yaw = this.pitch = 0
  }
  advance(dt: number) {
    if (!this.active || dt <= 0) return
    const { train: m, route } = this
    this.elapsed += dt
    if (this.state === 'chain') {
      m.s = Math.min(0, m.s + LIFT_SPEED * dt)
      if (m.s === 0) {
        this.state = 'coast'
        this.elapsed = 0
      }
    } else if (this.state === 'coast' || this.state === 'return') {
      advance(route.rail, m, dt)
      this.furthest = Math.max(this.furthest, m.s)
      if (m.s >= route.brake) {
        this.state = 'braking'
        this.brakeSpeed = m.v
        this.elapsed = (m.s - route.brake) / m.v
      } else {
        // A very slow crest is still a pass. Only stop when resistance can
        // actually hold the train, or after showing the first 13 m of rollback.
        if (Math.abs(m.v) < 1e-3 && acceleration(route.rail, m.s, 0, TRAIN) === 0) m.v = 0
        if (m.v < 0 && this.state === 'coast') {
          this.state = 'return'
          this.rollback = m.s
        }
        if ((this.state === 'return' && (m.s < this.rollback - 13 || m.v >= 0)) || m.v === 0) this.state = 'stalled'
      }
    }
    if (this.state === 'braking') {
      const t = clamp((this.elapsed * this.brakeSpeed) / (2 * BRAKE_RUN))
      m.v = this.brakeSpeed * (1 - t * t * (3 - 2 * t))
      m.s = route.brake + BRAKE_RUN * (2 * t - 2 * t ** 3 + t ** 4)
      if (t === 1) {
        this.state = 'lights'
        this.elapsed = 0
      }
    }
    if (this.state === 'lights') {
      this.light = clamp(this.elapsed / 1.38)
      if (this.light === 1) this.state = 'parked'
    }
  }
}
