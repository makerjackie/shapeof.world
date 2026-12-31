/** SI throughout. All elevations are measured from the grass, not sea level. See SOURCES.md. */
export const G = 9.80665
export const HILL_END = 133,
  CIRCLE = 168,
  DROP = 198
export const CREST = 113 * 0.3048,
  VALLEY = 2.6,
  SECOND = 20,
  MIN_HILL = 12
export const LIFT_SPEED = 2.6,
  ENTRY = 55 * 0.44704,
  RISE = 21.5
export const CAR = 2.45,
  OFFSETS = [1.5, 0.5, -0.5, -1.5].map((i) => i * CAR)
export const TRAIN = { rolling: 0.014, drag: (0.5 * 1.225 * 0.8 * 2.55) / 7000, offsets: OFFSETS }
export type Train = { rolling: number; drag: number; offsets: readonly number[] }
export type Motion = { s: number; v: number }
export type Pose = { x: number; y: number; angle: number; k: number }
type Knot = Pose & { s: number }
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))

/** Find positions by travelled distance. Straight tangents continue beyond each end. */
export class Rail {
  start: number
  end: number
  constructor(
    private knots: Knot[],
    readonly side = 1,
  ) {
    this.start = knots[0].s
    this.end = knots[knots.length - 1].s
  }

  at(s: number): Pose {
    const a = this.knots
    let lo = 0,
      hi = a.length - 1
    if (s < this.start || s > this.end) {
      const p = a[s < this.start ? lo : hi]
      return { x: p.x + (s - p.s) * Math.cos(p.angle), y: p.y + (s - p.s) * Math.sin(p.angle), angle: p.angle, k: 0 }
    }
    while (hi - lo > 1) {
      const i = (lo + hi) >> 1
      if (a[i].s <= s) lo = i
      else hi = i
    }
    const p = a[lo],
      q = a[hi],
      ds = q.s - p.s,
      u = (s - p.s) / ds
    const b = u * (1 - u),
      w = b * ds
    // Hermite positions keep wheel contacts smooth. The angle integrates the linear curvature.
    const h = p.angle,
      j = q.angle
    return {
      x: mix(p.x, q.x, u + b * (2 * u - 1)) + w * ((1 - u) * Math.cos(h) - u * Math.cos(j)),
      y: mix(p.y, q.y, u + b * (2 * u - 1)) + w * ((1 - u) * Math.sin(h) - u * Math.sin(j)),
      angle: mix(h, j, u) + (w * (p.k - q.k)) / 2,
      k: mix(p.k, q.k, u),
    }
  }
}

export type Hills = { rail: Rail; valley: number; summit: number; finish: number; height: number; radius: number }
export function hills(height = SECOND, radius = 18): Hills {
  height = clamp(height, MIN_HILL, CREST)
  const knots: Knot[] = []
  let s = 0
  // The lead-in is a chain incline with a rounded crown. Follow the cubic derivatives
  // rather than estimating the radius from a polygonal 3D mesh.
  function add(x: number, y: number, dx: number, dy: number, ddx = 0, ddy = 0) {
    const prev = knots.at(-1)
    if (prev) s += Math.hypot(x - prev.x, y - prev.y)
    knots.push({ x, y, s, angle: Math.atan2(dy, dx), k: (dx * ddy - dy * ddx) / Math.hypot(dx, dy) ** 3 })
  }
  const slope = 0.67,
    crown = 6.3
  for (let x = -50; x < -crown; x += 0.25) add(x, CREST + slope * (x + crown / 2), 1, slope)
  for (let i = 0; i <= 120; i++) {
    const x = crown * (i / 120 - 1)
    add(x, CREST - (slope * x * x) / (2 * crown), 1, (-slope * x) / crown, 0, -slope / crown)
  }
  for (const knot of knots) knot.s -= s
  s = 0
  function hill(x0: number, y0: number, x3: number, y3: number, r0: number, r1: number) {
    const dy = y3 - y0,
      d = (2 * Math.abs(dy)) / 3
    const a = Math.sqrt(d * r0),
      b = Math.sqrt(d * r1),
      m = x3 - x0 - a - b
    for (let i = 1; i <= 560; i++) {
      const t = i / 560,
        u = 1 - t
      add(
        x0 + t * (a * (1 + u + u * u) + m * t * (3 - 2 * t) + b * t * t),
        y0 + dy * t * t * (3 - 2 * t),
        3 * (u * u * a + 2 * t * u * m + t * t * b),
        6 * dy * t * u,
        6 * (u * (m - a) + t * (b - m)),
        6 * dy * (1 - 2 * t),
      )
    }
  }
  hill(0, CREST, 43, VALLEY, crown / slope, 25)
  const valley = s
  hill(43, VALLEY, 88, height, 25, radius)
  const summit = s
  hill(88, height, HILL_END, VALLEY, radius, 25)
  return { rail: new Rail(knots), valley, summit, finish: s, height, radius }
}

/** Two mirrored Euler spirals. For half-length L and u=s/L, curvature
 * is π/L · (1-p + 2pu). Thus the total turn is always 2π and p=0 is a true circle. */
export function loop(shape: number, side = 1): Rail {
  const p = clamp(shape),
    n = 480
  const angle = (u: number) => Math.PI * u * (1 - p + p * u)
  const knots: Knot[] = []
  let x = 0,
    y = 0
  for (let i = 0; i <= n; i++) {
    if (i) {
      const a = angle((i - 0.5) / n)
      x += Math.cos(a) / n
      y += Math.sin(a) / n
    }
    const s = i / n
    knots.push({ x, y, s, angle: angle(s), k: Math.PI * (1 - p + 2 * p * s) })
  }
  const half = RISE / y
  for (const point of knots) {
    point.x = (point.x - x) * half
    point.y = point.y * half + VALLEY
    point.s *= half
    point.k /= half
  }
  for (let i = n - 1; i >= 0; i--) {
    const a = knots[i]
    knots.push({ ...a, x: -a.x, s: 2 * half - a.s, angle: 2 * Math.PI - a.angle })
  }
  return new Rail(knots, side)
}

/** Positive when the seat pushes into the bend. A negative value requires a restraint. */
export const load = (p: Pose, v: number) => Math.cos(p.angle) + (p.k * v * v) / G
export function centre(rail: Rail, s: number, train: Train = TRAIN) {
  let h = 0
  for (const offset of train.offsets) h += rail.at(s + offset).y
  return h / train.offsets.length
}
export const energy = (rail: Rail, m: Motion, train: Train = TRAIN) => G * centre(rail, m.s, train) + m.v ** 2 / 2

export function acceleration(rail: Rail, s: number, v: number, train: Train) {
  let slope = 0,
    bearing = 0
  for (const d of train.offsets) {
    const p = rail.at(s + d)
    slope += Math.sin(p.angle)
    bearing += Math.abs(load(p, v))
  }
  const weight = G / train.offsets.length
  const drag = train.drag * v * v + train.rolling * bearing * weight
  // At rest rolling resistance may balance the slope, but can never start a train.
  if (Math.abs(v) < 1e-6) return -Math.sign(slope) * Math.max(0, Math.abs(slope) * weight - drag)
  return -slope * weight - Math.sign(v) * drag
}

/** Integrate (ds/dt,dv/dt) together. Same equation on the return journey. */
export function advance(rail: Rail, m: Motion, seconds: number, train: Train = TRAIN) {
  const n = Math.ceil(seconds * 180),
    h = seconds / n
  for (let i = 0; i < n; i++) {
    const { s, v } = m
    const a = acceleration(rail, s, v, train),
      v2 = v + (a * h) / 2
    const b = acceleration(rail, s + (v * h) / 2, v2, train),
      v3 = v + (b * h) / 2
    const c = acceleration(rail, s + (v2 * h) / 2, v3, train),
      v4 = v + c * h
    const d = acceleration(rail, s + v3 * h, v4, train)
    m.s += (h * (v + 2 * v2 + 2 * v3 + v4)) / 6
    m.v += (h * (a + 2 * b + 2 * c + d)) / 6
    if (v * m.v <= 0 && acceleration(rail, m.s, 0, train) === 0) m.v = 0
  }
  return m
}

export type Reading = { s: number; v: number; g: number }
export type Trial = { peak: Reading; top: Reading | null; exit: Reading | null }
/** Spatial integration predicts readings immediately while a hand reshapes a loop.
 * d(v²/2)/ds = a. Use a midpoint step and stop at a turning point. */
export function predict(rail: Rail, speed: number, train: Train = TRAIN): Trial {
  const n = 640,
    ds = rail.end / n
  let v = speed,
    top: Reading | null = null
  let peak = { s: 0, v, g: load(rail.at(0), v) }
  for (let i = 0; i < n; i++) {
    const s = i * ds,
      v2 = v * v
    const half = Math.max(0, v2 + ds * acceleration(rail, s, v, train))
    const next = v2 + 2 * ds * acceleration(rail, s + ds / 2, Math.sqrt(half), train)
    if (next <= 0) return { peak, top, exit: null }
    v = Math.sqrt(next)
    const at = (i + 1) * ds,
      g = load(rail.at(at), v)
    if (i === n / 2 - 1) top = { s: at, v, g }
    if (g > peak.g) peak = { s: at, v, g }
  }
  return { peak, top, exit: { s: rail.end, v, g: load(rail.at(rail.end), v) } }
}
